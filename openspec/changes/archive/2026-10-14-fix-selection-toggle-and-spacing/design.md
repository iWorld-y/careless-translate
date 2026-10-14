# Design

## Context

现状（已定位的根因，见探索结论）：

1. `src/content/selection-trigger.ts` 的 `resolveSelectionContainers` 取 `node.parentElement`（可能是 token span 的父元素或 token 本身），与 `paragraph-builder.ts` 的段落容器解析（`closest("p, li, blockquote, h1~h6") ?? parentElement`）不一致。替换后重新框选时 `activeRegion` 记忆的是错误层级，`regionHasReplacement` 查不到祖先上的 `data-careless-fragment`，还原分支不可达，且 `activeRegion` 被污染后无框选切换路径也失效。
2. `src/content/replacement-engine.ts` 的 `createReplacementFragment` 逐字符游走，命中替换项就 append token span，相邻 token 之间不插分隔，中文无空格导致 `sciencehistory` 粘连。
3. 有新框选时的语义是「还原 → 立即重换」（`selection-trigger.ts` 的 range 分支），用户无法通过框选触发纯还原。

## Goals / Non-Goals

- Goals：Alt+A 成为纯状态翻转键（还原 ⇄ 换词）；框选已替换文本能正确还原；替换词与相邻西文、汉字之间有可读的分隔（GB/T 15834—2011）。
- Non-Goals：不改消息契约与领域类型；不改 background/LLM 层与缓存键；不改整页混合模式的自动替换行为；不处理「token 与标点/空白之间加空格」的需求（明确不加，标点保持紧跟）。

## Decisions

### D1. 容器解析统一到段落容器

`resolveSelectionContainers` 改为复用段落容器解析逻辑。`paragraph-builder.ts` 中的 `resolveParagraphContainer` 与选择器常量 `PARAGRAPH_HOST_SELECTORS` 导出（或提取到共享模块），selection-trigger 直接调用，保证两处「段落」定义永远一致。

替代方案：在 selection-trigger 里复制同一选择器——被否决，两处定义将来会漂移。

### D2. Alt+A 统一为状态翻转

`createSelectionTrigger` 的触发函数收敛为单一路径：

```
解析段落容器组（有框选→选区解析并更新记忆；无框选→记忆区域且 isConnected）
  → 组内任一容器 hasManagedReplacement？
      → 是：restoreRegion，return
      → 否：scanAndReplace
```

移除现有 range 分支里「`regionHasReplacement` 则先还原再 `scanAndReplace`」的逻辑。空段落组（选区落在不可替换区域）保持现状：不动作。还原后重换命中 background 缓存，无额外模型调用。

### D3. 依据 GB/T 15834—2011 在 token 与西文/汉字边界插空格

在 `createReplacementFragment` 内做，不引入后处理。依据《标点符号用法》（GB/T 15834—2011）中西文单词、数字与汉字之间加一个空格的排版惯例：

- 追踪上一个 append 的节点；当前命中替换项且上一节点也是 token span 时，先 append 空格文本节点再 append token。
- token 右邻是拉丁字母/数字字符（`[A-Za-z0-9]`）时同样插空格。
- token 右邻是中日韩汉字时也插空格（如「学点科学吧」→ `学点 science 吧`），避免西文与汉字混排的阅读卡顿。
- 右邻是标点或空白时不插：「吧、science」保持标点紧跟，「 science 」不会出现双空格。

替代方案：渲染后再正则修补——被否决，需要二次遍历且容易误伤引号/标点场景。

### D4. 判定「区域是否已替换」的粒度保持容器级

`regionHasReplacement` 继续按容器 `hasManagedReplacement` 判断（任一容器已替换即整组还原）。段落组来自同一次框选解析，状态天然一致，不做 per-container 翻转。

## Risks / Trade-offs

- 翻转语义下快速连按 Alt+A：`isScanInFlight` 守卫会忽略换词中的按键（不还原也不换词），可能感觉「按了没反应」。接受，保持守卫避免并发写 DOM。
- 空格插入依赖 LLM 返回的 source 边界与原文精确匹配（现状如此）；若模型返回的 source 与原文有差异，validator 已过滤，不会出现错位。
- 测试需覆盖 jsdom 下 `closest` 行为，`selection-trigger` 现有测试要按新语义调整（特别是 `select -> replace -> restore -> replace` 场景扩展为「替换后重新框选 → 纯还原」）。

## Migration Plan

单次提交内完成：容器解析 + 触发状态机 + 空格插入 + 测试更新。无持久化数据迁移，无消息契约变化。E2E（`tests/e2e/replacement.spec.ts`）中若有依赖旧「框选必重换」语义的用例需同步修正。
