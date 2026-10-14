# Tasks

## 1. 容器解析修复

- [x] 1.1 从 `paragraph-builder.ts` 导出 `PARAGRAPH_HOST_SELECTORS` 与 `resolveParagraphContainer`（或提取到共享模块），供 selection-trigger 复用。
- [x] 1.2 `selection-trigger.ts` 的 `resolveSelectionContainers` 改为把文本节点解析到段落容器（`closest(PARAGRAPH_HOST_SELECTORS) ?? parentElement`），与整页扫描口径一致。

## 2. Alt+A 状态翻转

- [x] 2.1 重写 `createSelectionTrigger` 触发逻辑为单一路径：解析容器组 → 已替换则 `restoreRegion`，未替换则 `scanAndReplace`；移除 range 分支的「还原后立即重换」。
- [x] 2.2 更新 `tests/unit/selection-trigger.test.ts`：新增「替换后重新框选同一段落（含框选 token 内部）按 Alt+A → 纯还原」「还原 → 换词 → 还原完整循环」「在另一段落重新框选 → 记忆更新并换词，旧区域不动」用例；调整受旧语义影响的既有用例。

## 3. 相邻 token 空格

- [x] 3.1 `replacement-engine.ts` 的 `createReplacementFragment`：相邻 token span 之间插入空格文本节点；token 与紧邻拉丁字母/数字、中日韩汉字之间插入空格（GB/T 15834—2011）；与标点/空白之间不插入。
- [x] 3.2 更新 `tests/unit/replacement-engine.test.ts`：「科学历史 → science history」「存世50 → survive 50」「学点科学吧 → 学点 science 吧」「这是科学。 → 这是 science。」「还原后无新增空格」用例。

## 4. 回归验证

- [x] 4.1 `pnpm exec tsc --noEmit` 通过。
- [x] 4.2 `pnpm test` 全量单元/组件测试通过。
- [x] 4.3 检查 `tests/e2e/replacement.spec.ts` 是否有依赖旧「框选必重换」语义的用例，有则修正并跑对应 spec。
- [x] 4.4 手动验证：本地加载扩展，框选 → Alt+A 换词 → 反复 Alt+A 在还原/换词间切换；框选 token 内部单词按 Alt+A 能整段还原；粘连词出现空格。
