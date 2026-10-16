# Design

## Context

当前实现（见 proposal.md 的 Why）：

- 两阶段在 `src/background/replacement-service.ts`：阶段一 `resolveVocabularyPlan` 按「主机 + 模型」缓存 `VocabularyPlan`（`byParagraph` 以段落 ID 为键）；阶段二 `confirmParagraph` 每次都调模型，结果不缓存。
- 段落 ID 由 `src/content/paragraph-builder.ts` 按每次扫描的序号生成（`p-001`…）。单独框选不同段落会撞键：第二段被编为 `p-001`，可能错用第一段的选词结果。
- Alt+A 状态机在 `src/content/selection-trigger.ts`：单组「记忆区域」在换词/还原间翻转，重新框选覆盖记忆区域。
- 消息契约在 `src/shared/message.ts`（改前需确认，AGENTS.md 约定）。

## Goals / Non-Goals

**Goals:**

- 确认结果入缓存，还原后重换零模型调用。
- 修段落序号 ID 撞键：规划缓存按段落原文寻址。
- 累积式 Alt+A：换词逐段累积、无新框选全复原、再按全重显、之后翻转。

**Non-Goals:**

- 缓存不持久化到 `chrome.storage.local`（service worker 内存 Map，回收即失，重显未命中静默跳过）。
- 不改整页混合模式（popup `SET_PAGE_MODE`）与 MutationObserver 自动替换的路径。
- 不改两阶段提示词、并发上限与 JSON 契约。
- 不做"重显未命中后自动补调模型"的降级。

## Decisions

### D1. 缓存条目按段落原文寻址，一层缓存存两段数据

`VocabularyPlan.byParagraph` 的键从段落序号 ID 改为段落原文（`text`），值扩为 `{ planned: PlannedWord[], confirmed: ReplacementItem[] | null }`。`mapping` 仍按站点级键「主机 + 模型」整体存取。命中判定：条目存在且 `confirmed !== null` 时跳过该段两个阶段；仅 `planned` 存在时跳过规划、仍跑确认（与现状兼容）。

理由：确认结果由"原文 + 候选词"决定，原文寻址天然内容寻址，跨页面、跨框选口径都稳定。备选"内容哈希做键"被否：原文即可比较，无需哈希，调试时缓存内容可读。

段落 ID 仍随请求传给模型（提示词需要），但缓存不再用它定位。

### D2. 重显走同一条替换消息，靠请求标记区分

`ReplacementRequest` 增加可选字段 `source: "replace" | "reshow"`（缺省 `"replace"`），不新增消息类型。`source: "reshow"` 时 `getReplacements` 只查缓存：命中段返回缓存确认结果，未命中段返回空替换列表，全程不调模型。

理由：复用现有路由、守卫与响应结构，消息契约改动最小。备选"新增 RESHOW_REPLACEMENTS_MESSAGE"被否：多一条消息类型、多一套守卫，收益只有语义显式性。

### D3. 状态机：累积集合 + 相位翻转

`selection-trigger.ts` 重构为：

```
有新框选:
  容器组 = 解析选区段落
  已换词的容器 → restore + 移出集合（局部还原，含框选 token 内部情形）
  原文容器 → scanAndReplace，成功应用的段落加入 replaceSet
无新框选:
  phase === "replaced" 且 replaceSet 非空:
    restore 全部 replaceSet → 清空 → 这批容器转入 reshowSet, phase = "original"
  phase === "original" 且 reshowSet 非空:
    reshowSet 发 reshow 请求 → 命中的重新 apply 并转回 replaceSet
    未命中的移出 reshowSet
    phase = "replaced"
```

`replaceSet`/`reshowSet` 存段落容器引用，按键时过滤 `isConnected`（沿用现有失效语义：节点离页视为不存在）。成功应用的判定：`scanAndReplace` 返回实际应用了替换的容器列表（控制器需小幅改签名），失败段落不进集合，符合 spec 的「换词失败不进入累积集合」。

整页混合模式与 MutationObserver 路径不动：它们的替换不属于累积集合，全复原不波及（spec 场景「复原不波及非累积内容」）。

### D4. 确认结果缓存写入点在确认完成后

`confirmParagraph` 返回后立即把结果写入 `plan.byParagraph`（原文键）并 `cacheRepository.set`。与现状"规划后统一 set"合并为"规划 set 一次 + 每段确认 set 一次"，多写一次内存 Map 可忽略。

### D5. 消息契约与领域类型改动范围

- `src/shared/message.ts`：`ReplacementRequest` 加可选 `source` 字段（Ask first 项，已在 proposal 中列为外部可见变更，实施时向用户确认一次即可）。
- `src/domain/types.ts`：无改动（`ParagraphReplacement` 复用）。

## Risks / Trade-offs

- [service worker 回收清空缓存，重显永远未命中] → spec 已定义静默跳过；后续如需持久化另立变更。
- [段落原文作缓存键导致缓存条目膨胀（长段落文本）] → 内存 Map 单条数百字符，站点级规模可接受；不设淘汰策略。
- [确认缓存跨页面共享（同主机）] → 结果只依赖段落原文与模型，页面路径不参与，行为正确；与现规划缓存口径一致。
- [重显与整页模式替换交叠（同一容器既是累积集合成员又被 popup 模式还原）] → 重显 apply 以原文态容器为前提，`hasManagedReplacement` 判定跳过已替换容器，状态不破坏。
- [测试面较大：selection-trigger/replacement-service/replacement-controller 三个测试文件需按新语义重写] → tasks 拆分先后，先缓存层后状态机。

## Migration Plan

一次提交内完成，无数据迁移（缓存是易失内存）。旧缓存条目（序号键）在 service worker 下一次回收后自然消失，无需清理代码。

## Open Questions

无。
