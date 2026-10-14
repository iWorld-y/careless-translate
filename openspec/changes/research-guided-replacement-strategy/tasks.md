# Tasks: research-guided-replacement-strategy

## 1. 契约与存储层变更

- [ ] 1.1 从 `src/domain/types.ts` 移除 `DifficultyLevel`/`DensityLevel` 及 `ExtensionSettings.difficulty`/`density` 字段，并删除 `ReplacementItem.level`（无消费方）；从 `src/shared/message.ts` 的 `ReplacementRequest` 移除 `difficulty`/`density`。验证：`pnpm exec tsc --noEmit` 报出全部受影响引用点。
- [ ] 1.2 更新 `src/config/defaults.ts` 与 `src/config/storage.ts`：默认设置与 `updateSettings` 合并逻辑不再包含两字段，`loadSettings` 容忍并剥离旧存储中的残留字段。验证：更新并运行 `pnpm exec vitest run tests/unit/storage.test.ts`。

## 2. 规划与确认 prompt 及解析器

- [ ] 2.1 重写 `src/llm/prompt.ts`：新增 `buildPlanningPrompt`（可猜性优先、实词优先、多义词优先、每段数量上限约束，返回带 paragraphId 出处的映射列表）与 `buildConfirmationPrompt`（给定候选映射，结合整段语境确认/纠正/否决），移除原 difficulty/density 参数。验证：新增 `tests/unit/prompt.test.ts` 断言指令文案与载荷序列化。
- [ ] 2.2 扩展 `src/llm/parser.ts`：新增规划响应解析（`{source,target,paragraphId}` 列表，去重、映射一致性校验）与确认响应解析（复用 `isValidReplacementItem`），新增密度截断函数（每段上限 low 1 / medium 3 / high 5，短段按汉字数近似估算词数后减半、向上取整，按条目顺序截断）与英文虚词黑名单过滤（target 为 the/is/of 等功能词的条目丢弃）。验证：新增 `tests/unit/planning-parser.test.ts` 覆盖超限截断、短段减半、target 非拉丁被拒、虚词 target 被拒。

## 3. 后台两阶段替换服务

- [ ] 3.1 重构 `src/background/replacement-service.ts`：阶段一规划（缓存未命中时）→ 阶段二逐段确认（保持 6 路并发、顺序回填）；规划失败时本次换词整体失败（不降级）；规划结果为空时直接返回空替换。验证：更新 `tests/unit/replacement-service.test.ts` 覆盖两阶段调用顺序、整体失败与空映射路径。
- [ ] 3.2 页面级映射表缓存：以「页面主机（hostname）+ model」为键复用 `CacheRepository` 存映射表，二次触发时命中条目跳过规划直接进入阶段二。验证：`tests/unit/replacement-service.test.ts` 断言第二次请求只发确认请求。
- [ ] 3.3 移除段落级结果缓存：删除 `buildParagraphCacheKey` 与段落确认结果的缓存读写（映射表承担缓存职责，见 design 决策 6），`cache-repository.ts` 中仅保留映射表所需能力。验证：`pnpm exec tsc --noEmit` 通过，`tests/unit/replacement-service.test.ts` 不再断言段落缓存命中。

## 4. 内容脚本与 UI 移除

- [ ] 4.1 更新 `src/content/replacement-controller.ts`：请求载荷移除 difficulty/density。验证：`pnpm exec tsc --noEmit` 通过。
- [ ] 4.2 `entrypoints/popup/App.tsx`：移除难度、密度两个 section 及 `DIFFICULTY_OPTIONS`/`DENSITY_OPTIONS`/标签映射/`SegmentGroup` 等因本次改动而不再使用的常量与组件，并清理 popup.css 中仅剩死代码的 `brutal-seg` 分段控件样式（若 options 仍使用则保留）。验证：更新 `tests/unit/popup-app.test.tsx`（断言分段控件不存在、开关与还原按钮行为不变）。
- [ ] 4.3 `entrypoints/options/App.tsx`：草稿对比逻辑移除两字段。验证：更新并运行 `tests/unit/options-form.test.tsx`。

## 5. E2E 与全量验证

- [ ] 5.1 更新 `tests/e2e/` 中模型端点拦截的请求/响应桩为两阶段形态，断言请求载荷不含 difficulty/density。验证：`pnpm test:e2e` 相关 spec 通过。
- [ ] 5.2 全量回归：`pnpm exec tsc --noEmit` → `pnpm test` → `pnpm build`。验证：三者全部通过，`.output/chrome-mv3/` 构建成功。
