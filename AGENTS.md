# 仓库规范

## 目的

该仓库是一个名为 `Careless Translate` 的 WXT 浏览器扩展。  
其功能是在中文页面中混合插入英文词汇，同时保留 DOM 结构，并支持快速还原。  
请将本文档作为在此仓库中工作的编码代理的操作指南。

## 规范来源

- 仓库本地 `AGENTS.md`：此前不存在此文件。
- Cursor 规则：未发现 `.cursorrules` 文件或 `.cursor/rules/` 目录。
- Copilot 规则：未发现 `.github/copilot-instructions.md` 文件。
- 团队约定：与用户沟通使用中文。
- 团队约定：将计划和项目文档保存在 `docs/` 目录下。

## 技术栈与结构

- 包管理器：`pnpm`
- 语言：TypeScript，启用 `strict: true`
- 用户界面：React 19（位于 `entrypoints/popup/` 和 `entrypoints/options/`）
- 扩展框架：WXT
- 单元测试：Vitest
- 端到端测试（E2E）：Playwright
- `entrypoints/background.ts`：后台脚本引导
- `entrypoints/content.ts`：内容脚本引导与页面生命周期绑定
- `src/background/`：消息路由、缓存、模型协调
- `src/config/`：默认配置与存储助手
- `src/content/`：页面检测、扫描、替换、还原、悬浮提示、DOM 变动处理
- `src/domain/`：共享领域类型
- `src/llm/`：Prompt 构建器、API 客户端、解析器
- `src/shared/`：类型化的运行时消息契约
- `tests/unit/`：Vitest 单元测试与组件测试
- `tests/e2e/`：Playwright 扩展测试与测试夹具
- `docs/`：计划与产品文档

## 安装、构建与运行

- 安装依赖：`pnpm install`
- 开发模式：`pnpm dev`
- 生产构建：`pnpm build`
- 打包扩展：`pnpm zip`

## 代码检查、类型检查与测试命令

当前仓库未配置专用的 ESLint、Prettier、Biome 或 Ruff。  
目前的静态分析关卡是 TypeScript 类型检查。

- 当前等效 lint 命令：`pnpm exec tsc --noEmit`
- 所有单元测试：`pnpm test`
- 单元测试监听模式：`pnpm test:watch`
- 所有 E2E 测试：`pnpm test:e2e`
- 完整扩展构建：`pnpm build`

## 运行单个测试

- 单个 Vitest 文件：`pnpm exec vitest run tests/unit/parser.test.ts`
- 按名称运行单个 Vitest 测试：`pnpm exec vitest run tests/unit/parser.test.ts -t "drops invalid replacement items"`
- 单个 React/jsdom 文件：`pnpm exec vitest run tests/unit/settings-form.test.tsx`
- 单个 Playwright 文件：`pnpm exec playwright test tests/e2e/replacement.spec.ts`
- 按标题运行单个 Playwright 测试：`pnpm exec playwright test tests/e2e/replacement.spec.ts -g "restores original text without reload"`
- 列出 Playwright 测试（不运行）：`pnpm exec playwright test tests/e2e/replacement.spec.ts --list`

## 完成前的推荐验证步骤

优先运行最窄范围的检查，必要时再逐步扩大。

1. `pnpm exec tsc --noEmit`
2. `pnpm exec vitest run <被修改的测试文件>`
3. 若涉及 E2E 敏感变更，运行：`pnpm exec playwright test <被修改的 spec 文件>`
4. 在修改入口点、清单或打包逻辑后，运行：`pnpm build`

多文件变更后的全面终检命令：

- `pnpm exec tsc --noEmit`
- `pnpm test`
- `pnpm test:e2e`
- `pnpm build`

## 架构预期

- 将模型调用、缓存和请求协调逻辑保留在 `src/background/` 中，**不要**放在内容脚本中。
- 内容脚本应专注于 DOM 扫描、文本替换、还原以及基于消息驱动的页面更新。
- 消息载荷与消息守卫逻辑应放在 `src/shared/message.ts` 中。
- 可复用的领域契约应放在 `src/domain/types.ts` 中。
- 持久化设置应保存在 `chrome.storage.local` 中，并在必要时提供便于测试的回退机制。

## 导入规范

- 所有地方均使用 ES 模块语法。
- 按以下顺序分组导入：Node 内置模块 → 外部包 → 内部模块。
- 当存在多个导入组时，用空行分隔各组。
- 在 Playwright 及其他 Node 端代码中，为 Node 内置模块添加 `node:` 前缀。
- 类型导入优先使用 `import type`。
- 保留相对路径，除非仓库已采用别名系统，否则不要引入别名。

## 代码格式化

- 遵循现有风格：双引号、分号、多行对象/数组/调用中的尾随逗号。
- 优先使用简短命名函数，而非密集的內联抽象。
- 在函数内部用空行分隔逻辑步骤。
- 保持 JSX 简洁；除非能显著减少重复，否则避免使用复杂模式。
- 引入新本地模式前，优先匹配周围文件的风格。

## TypeScript 与类型

- 保持 `strict` TypeScript 兼容性。
- 导出函数需显式标注参数与返回类型。
- 当有助于可读性或类型收窄时，重要局部变量应显式标注类型。
- 领域契约优先使用 `interface` 与字符串字面量联合类型。
- 不受信任的外部输入使用 `unknown`，并通过守卫函数进行类型收窄。
- 除非绝对必要且有充分理由，否则避免使用 `any`。
- 返回默认值或持久化设置时，克隆可变数组与对象。

## 命名约定

- React 组件、接口、导出类型使用 `PascalCase`。
- 函数、辅助方法、变量使用 `camelCase`。
- 顶层常量与消息标识符使用 `UPPER_SNAKE_CASE`。
- 使用与行为相关的描述性名称，而非实现细节。
- 浏览器消息常量应明确命名，例如 `REQUEST_REPLACEMENTS_MESSAGE`。
- 尽可能为注入的 DOM 类名、ID 和 data 属性添加 `careless-translate-` 前缀。

## 错误处理

- 当上游 API 或解析契约失败时，抛出 `Error` 对象。
- 在异步边界（如消息路由器）捕获错误，并将其转换为安全的响应载荷。
- 核心流程中不应静默吞没错误，除非有明确且安全的回退策略。
- 对于格式错误的 LLM 输出，应清理为空替换列表，而非导致页面崩溃。
- 对 DOM 操作采用“失败开放”策略：若无法安全应用替换，则保持原内容不变。

## 异步与副作用

- 优先使用 `async`/`await`，而非嵌套 Promise 链。
- 若有意触发 Promise 但不等待其完成，请使用 `void` 前缀。
- 将副作用保持在入口点与协调层附近。
- 尽可能使解析与转换辅助函数保持无副作用。

## DOM 与内容脚本安全

- 不要使用 `innerHTML` 重写文章内容。
- 优先使用 `Text`、`TreeWalker`、`DocumentFragment`、`textContent` 和 `dataset`。
- 尽可能保留原始 DOM 层级结构。
- 跳过忽略区域，如 `a`、`code`、`input`、`pre`、`script`、`style`、`textarea`、隐藏内容以及 `contenteditable` 区域。
- 使用“最长匹配优先”的替换顺序，防止短匹配破坏长匹配。
- 使用专用宿主与 `ShadowRoot` 隔离注入的悬浮提示样式。

## React UI 约定

- 使用函数组件。
- 保持弹窗与选项表单由状态控制。
- 在 `useEffect` 中加载持久化设置。
- 使用小型辅助函数进行显示到存储的转换，例如黑名单文本域解析。
- 仅在能澄清派生状态或避免重复格式化工作时使用 `useMemo`。

## 测试约定

- 单元与组件测试放在 `tests/unit/`。
- 浏览器流程测试放在 `tests/e2e/`。
- 使用 `describe` 与 `it`，测试名称应聚焦于行为。
- 对于 DOM 或 React 测试，必要时添加 `// @vitest-environment jsdom`。
- 使用 `@testing-library/react` 与 `@testing-library/jest-dom` 进行 UI 断言。
- 当模块初始化顺序重要时，使用 `vi.mock` 与 `vi.hoisted`。
- 保持测试夹具最小化且贴近真实场景。
- 在 E2E 测试中，拦截模型端点，而非调用真实外部 API。

## 扩展特定约定

- 后台代码负责缓存与替换请求协调。
- 内容脚本应通过类型化运行时消息请求替换。
- 选项与弹窗 UI 应更新持久化设置，而非创建不一致的本地状态。
- 当设置变更时，复用现有的存储与消息传递流程。
- 保持新功能符合 Manifest V3 与 WXT 入口点预期。

## 文档与代理行为

- 使用中文响应用户。
- 将新计划、设计笔记等文档放在 `docs/` 下。
- 实现计划放在 `docs/plans/` 下。
- 除非实际运行 `pnpm exec tsc --noEmit` 或配置了真实 linter，否则不要声称 lint 通过。
- 除非运行了相关命令，否则不要声称测试通过。
- 优先提交小型、可审查的变更，并保留当前架构边界。
