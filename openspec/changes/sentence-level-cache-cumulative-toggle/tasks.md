# Tasks

## 1. 缓存层：段落原文寻址与确认结果缓存

- [ ] 1.1 改 `src/background/cache-repository.ts`：`VocabularyPlan.byParagraph` 的键改为段落原文，条目值扩为 `{ planned: PlannedWord[]; confirmed: ReplacementItem[] | null }`，`clonePlan` 同步适配。验证：`pnpm exec tsc --noEmit` 通过。
- [ ] 1.2 改 `src/background/replacement-service.ts`：规划缺失判定改为按原文键查 `planned`；确认完成后写入 `confirmed` 并 set 缓存；命中 `confirmed` 的段落跳过规划与确认。验证：更新 `tests/unit/replacement-service.test.ts` 新增"同原文第二次请求零模型调用"与"不同段落原文不互相命中"用例，`pnpm exec vitest run tests/unit/replacement-service.test.ts` 通过。

## 2. 消息契约：重显请求标记

- [ ] 2.1 在 `src/shared/message.ts` 的 `ReplacementRequest` 增加可选 `source?: "replace" | "reshow"`（缺省 replace，向用户确认契约变更后动手）。验证：`pnpm exec tsc --noEmit` 通过。
- [ ] 2.2 `replacement-service.ts` 的 `getReplacements` 支持 `source: "reshow"`：只查缓存返回确认结果，未命中返回空替换列表，不调模型。验证：`tests/unit/replacement-service.test.ts` 新增"reshow 请求零模型调用、命中段返回缓存结果、未命中段返回空"用例并通过。

## 3. 内容脚本：累积式状态机

- [ ] 3.1 改 `src/content/replacement-controller.ts`：`scanAndReplace` 返回实际应用了替换的容器列表（供触发器判定哪些段落进入累积集合）。验证：更新 `tests/unit/replacement-controller.test.ts` 断言返回值，`pnpm exec vitest run tests/unit/replacement-controller.test.ts` 通过。
- [ ] 3.2 重写 `src/content/selection-trigger.ts` 为累积状态机（design D3）：新框选按容器状态分流（原文段换词入集合、已换段局部还原出集合）；无新框选在「全部复原 → 全部重显」间按相位翻转；`replaceSet`/`reshowSet` 过滤 `isConnected`。验证：重写 `tests/unit/selection-trigger.test.ts`，覆盖 spec delta 的全部场景（逐段累积、框选已换段整组还原、全复原、全重显、重显未命中静默、重显后继续翻转、节点离页失效、失败段不入集合），`pnpm exec vitest run tests/unit/selection-trigger.test.ts` 通过。
- [ ] 3.3 `entrypoints/content.ts` 无需改动确认（触发器签名兼容则不动）。验证：`pnpm exec tsc --noEmit` 通过。

## 4. 回归与构建

- [ ] 4.1 全量单测与类型检查：`pnpm exec tsc --noEmit && pnpm test`。验证：全部通过。
- [ ] 4.2 E2E：`pnpm test:e2e`（拦截模型端点，确认重显场景不发模型请求）。验证：通过；若现有 E2E 断言依赖旧翻转语义则同步修正。
- [ ] 4.3 `pnpm build` 确认产物完整（改了消息契约，属于入口敏感变更）。验证：构建成功。
