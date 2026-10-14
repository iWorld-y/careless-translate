# Tasks

## 1. 选区采集模块

- [x] 1.1 新增 `src/content/selection-collector.ts`：从 `window.getSelection()` 取首个 Range，collapsed 返回 null；对 `getEligibleTextNodes(pageRoot)` 过滤 `range.intersectsNode`，返回相交文本节点列表。验证：`tests/unit/selection-collector.test.ts`（jsdom 手工构造 Range）覆盖 collapsed、跨段落相交、选区落在忽略区域（a/code）时为空。
- [x] 1.2 验证 1.1 模块对"选区仅覆盖段落一部分"返回该段落全部文本节点（整段处理语义）。验证：单测断言返回节点所属容器与段落容器一致。

## 2. 扫描范围收窄与状态机

- [x] 2.1 `entrypoints/content.ts`：`scanAndReplace` 支持传入段落容器列表（逐容器收集文本节点后走现有分段/请求/替换流程），popup 广播路径传 `pageRoot` 行为不变。验证：`pnpm exec tsc --noEmit` 通过；现有 E2E `replacement.spec.ts` 全绿。
- [x] 2.2 新增 `activeRegion: HTMLElement[]` 状态与 keydown 状态机（见 design.md D3）：非 collapsed 选区 → 采集涉及的段落容器、已替换容器先 `restoreAll` 再记忆并换词；collapsed 且记忆有效 → 任一容器已替换则整组还原，否则整组重新换词；记忆容器 `isConnected` 过滤后为空 → 不生效。验证：单测以 jsdom 模拟按键序列「框选→换→还原→再换」断言 DOM 状态迁移。
- [x] 2.3 无选区且无有效记忆区域时按 Alt+A 不触发任何行为（不发请求、无 spinner）。验证：单测断言消息发送函数未被调用。

## 3. 测试与验证

- [x] 3.1 spinner 行为回归：框选路径下每个涉及段落容器末尾出现 spinner，请求返回后移除；失败时保持原文且 spinner 消失。验证：`tests/unit/` 组件测试 + 手动 `pnpm dev` 观察。
- [x] 3.2 E2E：模拟拖选段落 + Alt+A，拦截模型端点，断言仅选区涉及段落被替换、再按还原、区域外内容不受影响。验证：`pnpm exec playwright test tests/e2e/` 新增 spec 全绿。
- [x] 3.3 提交前全量验证：`pnpm exec tsc --noEmit` → `pnpm test` → 相关 E2E spec → `pnpm build`。验证：四步全部通过。
