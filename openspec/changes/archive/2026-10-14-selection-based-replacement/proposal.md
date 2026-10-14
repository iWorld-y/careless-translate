# Proposal

## Why

当前 Alt+A 对整个页面所有段落换词，用户无法控制范围：页面长时模型请求量大、等待久，且不相关的导航、侧栏文本也会被替换。改为鼠标框选驱动后，用户只对正在阅读的内容换词，请求更省、反馈更快、干扰更小。

## What Changes

- **BREAKING** Alt+A 快捷键行为变更：不再对整页触发换词/还原。
  - 无鼠标框选时按 Alt+A：不生效（无 activeRegion 记忆时）。
  - 框选文字后按 Alt+A：对选区涉及的段落（整段）换词，段落容器末尾显示加载动图。
  - 框选后反复按 Alt+A：在同一区域于「换词 ⇄ 还原」之间切换。
  - 重新框选后按 Alt+A：记忆新区域并换词；旧区域保持已替换状态不动。
- 选区涉及的段落为最小替换单位：框选半段时整段被换词（已确认接受）。
- 复用现有基础设施：文本节点过滤规则（`text-node-scanner`）、分段（`paragraph-builder`）、替换引擎（`replacement-engine`）、局部还原（`restore-manager` 传容器参数）、加载动图（`loading-indicator`）、后台缓存（段落原文为键，同段反复 toggle 命中）。
- popup 的页面模式广播（mixed/original）保留现状，整页替换路径与框选路径并存，本次不改 popup。
- 多 Range 选区（如 Ctrl 拖选）只取第一个 Range；跨 iframe 选区忽略（记录为设计决策，非本变更范围）。

## Capabilities

### New Capabilities

- `selection-replacement`: 内容脚本内基于鼠标选区的换词交互——框选驱动 Alt+A、区域记忆与还原/换词切换、段落级最小替换单位、加载动图与局部还原。

### Modified Capabilities

<!-- 无：popup-ui 的页面模式广播行为不变，options-ui 不涉及。 -->

## Impact

- `entrypoints/content.ts`：keydown 处理重构为「新选区 / 复用记忆区域」分支；新增 `activeRegion` 状态（段落容器引用 + `isConnected` 失效校验）。
- `src/content/paragraph-builder.ts` / 新增选区采集模块：从 `window.getSelection()` 的 Range 收集相交文本节点。
- `src/content/scan-and-replace` 调用链：`scanAndReplace` 的扫描范围从 `pageRoot` 收窄为传入的节点集合/容器列表。
- 不改动：`src/background/`（消息路由、缓存、模型调用）、`src/shared/message.ts` 消息契约、popup/options UI、`restore-manager` 现有实现（其 root 参数天然支持容器级还原）。
- 测试：新增选区采集与区域切换的单元测试；E2E 需模拟拖选 + Alt+A。
