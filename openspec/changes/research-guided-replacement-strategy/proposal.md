# Proposal: research-guided-replacement-strategy

## Why

当前插件的选词策略完全依赖模型的自由发挥：prompt 只说"选简单的日常英文词"，密度是模糊的 low/medium/high 指令，且每个段落独立请求模型，同一中文词在不同段落可能被换成不同英文词。两篇文献（Ong & Zhang 2018《System》语码转换阅读实验、Renduchintala et al. 2019 ACL BeA 混合语言文本构建）都指出：换在哪里比换多少更重要——不可猜的替换会破坏阅读，只有"读者能从上下文猜出词义"的替换才产生学习效果，且同一词的跨句重复曝光是巩固记忆的关键。当前实现缺少这三项核心约束。

同时，难度与密度的手动选择把文献结论推给了用户：文献一实验采用约 1% 的低密度（535 词文本 5 个目标词），文献二证明可猜性门槛应保守，这两项应由插件按研究结论内置，而不是让用户摸索。

## What Changes

- **BREAKING**：从 `ExtensionSettings`、消息契约 `ReplacementRequest` 中移除 `difficulty` 与 `density` 字段；popup 面板移除难度、密度两个分段选择控件；难度改用内部固定值，密度由文档级规划器按量化上限控制。
- 选词 prompt 增加"可猜性优先"约束：优先选择读者能从中文上下文推断出词义的实词（名词、动词、形容词），不替换虚词；优先多义词以强化上下文评估（evaluation）成分；替换数量按密度档位映射为每段数量硬上限（low 1 个、medium 2~3 个、high 4~5 个），且不超过段落词数的一定比例。
- 新增文档级词汇规划阶段：先对本次框选涉及的全部段落做一次统一选词规划，生成站点级词汇映射表（同一中文词固定映射到同一英文词，按「页面主机 + 模型」缓存），再逐段应用该映射表执行替换；同一词在站内后续出现时继续替换，形成重复曝光。
- 后台移除段落级结果缓存，映射表（规划结果）承担缓存职责；映射命中时跳过规划直接逐段替换。

## Capabilities

### New Capabilities

- `replacement-planning`：文档级词汇规划能力——统一选词规划、页面级词汇映射一致性、量化密度上限、逐段应用规划结果。

### Modified Capabilities

- `popup-ui`：移除"难度与密度的分段选择"需求，popup 不再提供难度与密度选择项。
- `selection-replacement`：换词请求的载荷不再携带 difficulty/density；替换行为改为"先规划、后逐段应用"，段落级替换的可见交互（框选、Alt+A、加载动图、还原切换）保持不变。

## Impact

- `src/domain/types.ts`、`src/shared/message.ts`：移除 `DifficultyLevel`/`DensityLevel` 相关字段（`ReplacementItem.level` 一并评估去留）。
- `src/config/defaults.ts`、`src/config/storage.ts`：设置项与迁移（旧存储中的 difficulty/density 字段需容忍并忽略）。
- `entrypoints/popup/App.tsx`：移除难度、密度两个 section 及相关常量。
- `entrypoints/options/App.tsx`：草稿对比逻辑中移除这两个字段。
- `src/content/replacement-controller.ts`：请求载荷调整；收集段落后一次性发给后台。
- `src/background/replacement-service.ts`：新增两阶段流程（规划 → 逐段应用），缓存粒度调整。
- `src/llm/prompt.ts`、`src/llm/parser.ts`：prompt 约束重写；解析器需接受规划阶段与替换阶段的两种响应形态。
- 测试：`tests/unit/popup-app.test.tsx`、`options-form.test.tsx`、`replacement-service.test.ts`、`parser.test.ts`、E2E 拦截载荷需同步更新。
