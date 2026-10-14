# Design

## Context

现状：`entrypoints/content.ts` 的 keydown 处理中，Alt+A 在 `hasManagedReplacement(pageRoot)` 为真时整页 `restoreAll`，否则 `scanAndReplace(pageRoot)` 整页扫描替换。popup 的 `SET_PAGE_MODE_MESSAGE` 广播复用同一条整页路径。替换引擎以"段落容器"为单位工作（`paragraph-builder` 按 `p/li/blockquote/h1-h6` 分段，`replacement-engine` 对容器内文本节点建 fragment），加载动图按段落容器挂载（`loading-indicator`）。`restore-manager.restoreAll(root)` 已接受任意 root 参数，天然支持容器级局部还原。后台缓存以段落原文为键（`cache-repository`），与触发入口无关。

约束（来自 AGENTS.md）：内容脚本只做 DOM 扫描/替换/还原；`careless-translate-` 前缀命名；禁止 innerHTML；DOM 操作失败开放。

## Goals / Non-Goals

**Goals:**

- Alt+A 语义改为选区驱动：新框选 → 记忆区域并换词；无新框选但有记忆区域 → 还原/换词切换；两者皆无 → 不生效。
- 扫描范围从 `pageRoot` 收窄为选区涉及的段落容器列表，其余流程（分段、请求、spinner、替换、还原）零改动复用。

**Non-Goals:**

- 不改 popup/options UI 与 `SET_PAGE_MODE_MESSAGE` 行为（整页路径保留，两条路径并存）。
- 不做"只替换选中的半句"（段落为最小单位，用户已确认接受）。
- 不做跨 iframe 选区、多 Range（Ctrl 拖选）支持。
- 不改后台消息契约与缓存实现。

## Decisions

### D1. 区域记忆存段落容器引用，不存 Range 或文本快照

`activeRegion: HTMLElement[]`（段落容器引用）。选区塌陷后 Range 失效而容器引用仍可用；toggle 判断直接对这些容器查 `hasManagedReplacement`。

- 备选：存 Range/Rect 重新定位 —— 需要维护几何映射，SPA 布局变化后易错位，放弃。
- 失效校验：按键时过滤 `container.isConnected === false` 的容器；全失效则视为无记忆区域（回到"不生效"分支）。

### D2. 选区→文本节点的采集用 `Range.intersectsNode` 过滤

新增选区采集模块：取 `window.getSelection()` 首个 Range（collapsed 视为无选区），对 `getEligibleTextNodes(pageRoot)` 的结果过滤 `range.intersectsNode(node)`，然后走现有 `buildParagraphs`。这样 ignored-region 过滤规则（a/code/pre/隐藏/contenteditable）与整页路径完全一致，不需要为选区另写一套规则。

- 备选：从 Range 的 startContainer/endContainer 向上找共同容器再扫描 —— 处理"选区起点在段落中间"的边界更繁琐，且容易漏掉部分相交的节点；`intersectsNode` 语义直接。

### D3. keydown 状态机：先判新选区，再判记忆区域

```
Alt+A 按下
  ├─ selection 非 collapsed
  │    ├─ 采集到涉及段落 → activeRegion = 这些段落；区域已替换的段落先 restore 再统一重扫（保证"重新框选=换词新区域"）
  │    └─ 采集为空（选区全在忽略区域）→ 不生效
  └─ selection 无 / collapsed
       ├─ activeRegion 有效（isConnected 过滤后非空）→ 逐容器查 hasManagedReplacement：
       │    ├─ 任一容器已替换 → restoreAll(activeRegion)（还原）
       │    └─ 全部未替换 → scanAndReplace(activeRegion)（再次换词，缓存命中）
       └─ 无有效记忆区域 → 不生效
```

"任一已替换即整组还原"而非逐容器独立 toggle：记忆区域是用户一次框选的原子单位，混着还原体验更怪。

- 备选：逐容器独立 toggle —— 同一框选跨越 3 个段落时可能出现 2 替换 1 还原的中间态，放弃。
- 说明：D3 中"区域已替换的段落先 restore"是为了让缓存路径和 `paragraphId` 稳定——restore 后段落文本回到原文，`buildParagraphs` 产出的段落文本与首次一致。首换时无此步骤。

### D4. `scanAndReplace` 增加范围参数，签名向容器列表演进

`scanAndReplace(root, pageUrl)` 保留，新增接受"段落容器列表"的入口：内部把 `getEligibleTextNodes` 的调用目标从单一 root 换为容器列表逐个扫描。popup 广播路径传 `pageRoot`，框选路径传容器列表，同一函数两条路径。

- `paragraphId` 生成逻辑（`p-001` 序号）不变：它是请求内临时标识，响应回填按序号匹配，与页面全局状态无关。
- `isScanInFlight` 防重入保留：框选路径与广播路径共用该标记，避免并发请求交错替换。

### D5. 缓存与并发不改动

后台缓存键 = pageUrl + 段落原文 + difficulty + density + model，段落文本在还原态下采集，反复 toggle 天然命中。MV3 service worker 空闲回收会清内存缓存（见探索阶段结论），属既有行为，不在本变更内改。

## Risks / Trade-offs

- [框选跨段落且部分段落已在忽略区域] → `intersectsNode` 过滤后仅采集 eligible 节点，其段落容器自然排除；采集为空时不生效。
- [记忆容器被 SPA 移除后残留引用] → 每次按键用 `isConnected` 过滤；过滤后为空即视为无区域。内存泄漏风险极低（引用随页面销毁）。
- [选区恰好覆盖替换后的 token span（用户在已替换区域重新框选）] → D3 分支按"新选区"处理：先 restore 涉及段落再重扫，等效于"对该区域重新换词"，行为可预期。
- [替换态下段落文本与原文不一致导致重复请求] → D3 的"先 restore 再重扫"保证采集文本总是原文；缓存未命中（worker 已回收）才真正调模型。
- [与 popup 整页路径的状态叠加（整页已替换 + 用户框选新区域）] → 整页已替换时用户框选的文本位于 fragment 内，`getEligibleTextNodes` 对 fragment 宿主内文本节点仍会采集（它们不在忽略标签内）→ D3 按"新选区"先 restore 涉及段落再重扫，行为一致；不做全局状态互斥。

## Migration Plan

单次发布，无数据迁移。快捷键行为变化属 BREAKING（proposal 已标注）：原"Alt+A 整页换词"用户改用 popup 页面模式或框选。回滚即 revert 提交，`scanAndReplace` 保留 root 入口使回滚面收敛在 `entrypoints/content.ts`。

## Open Questions

无。
