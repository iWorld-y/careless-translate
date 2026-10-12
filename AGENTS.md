# Careless Translate — Agent Instructions

## 目的

`Careless Translate`（粗心 Translate）是一个 WXT 浏览器扩展（Manifest V3）。在中文页面正文中按难度与密度混合插入英文词汇，保留 DOM 结构，支持一键还原原文。本文档是编码代理在本仓库工作的操作指南。

## Build & Run

```bash
pnpm install          # 安装依赖（pnpm 12；构建脚本白名单在 pnpm-workspace.yaml）
pnpm dev              # 开发模式（WXT dev，自动打开带扩展的浏览器）
pnpm build            # 生产构建，产物在 .output/chrome-mv3/
pnpm zip              # 打包扩展分发压缩包
```

本地加载调试：Chrome 打开 `chrome://extensions` → 开启开发者模式 → 「加载已解压的扩展程序」选择 `.output/chrome-mv3`。

## Testing

仓库未配置 ESLint/Prettier/Biome，静态分析关卡是 TypeScript 类型检查。

```bash
pnpm exec tsc --noEmit                # 类型检查（等效 lint）
pnpm test                             # 全部单元/组件测试（Vitest）
pnpm exec vitest run tests/unit/parser.test.ts            # 单个测试文件
pnpm exec vitest run tests/unit/parser.test.ts -t "drops invalid replacement items"  # 按名称
pnpm test:e2e                         # Playwright E2E
pnpm exec playwright test tests/e2e/replacement.spec.ts -g "restores original text"  # 单个 E2E
```

提交前验证顺序（先窄后宽）：`tsc --noEmit` → 改动相关的 vitest 文件 → E2E 敏感变更跑对应 spec → 改入口点/清单/打包逻辑后 `pnpm build`。

## Project Structure

```
entrypoints/
├── background.ts     # 后台脚本引导
├── content.ts        # 内容脚本引导与页面生命周期绑定
├── popup/            # 弹窗 UI（React）：App.tsx + popup.css（380px，neobrutalism）
└── options/          # 设置页 UI（React）：App.tsx + app.css
src/
├── background/       # 消息路由、缓存、模型调用协调（逻辑禁止下沉到内容脚本）
├── config/           # 默认配置与 chrome.storage.local 存取助手
├── content/          # 页面检测、扫描、替换、还原、悬浮提示、MutationObserver
├── domain/           # 共享领域类型（types.ts）
├── llm/              # Prompt 构建器、API 客户端、解析器
├── shared/           # 类型化运行时消息契约（message.ts）
└── ui/               # popup 与 options 共享的 CSS（brutalism.css 设计令牌）
tests/
├── unit/             # Vitest 单元与组件测试（jsdom）
└── e2e/              # Playwright 扩展测试
docs/                 # 计划、产品文档、设计原型快照（prototypes/）
openspec/             # OpenSpec 变更管理：changes/（活跃+archive）、specs/（主 spec）
```

## Code Style

- TypeScript `strict: true`；导出函数显式标注参数与返回类型，关键局部变量宜显式标注。
- 双引号、分号、多行对象/数组尾随逗号；优先简短命名函数；函数内用空行分隔逻辑步骤。
- 导入顺序：Node 内置（Node 端代码加 `node:` 前缀）→ 外部包 → 内部模块，组间空行；类型导入用 `import type`；保留相对路径，不引入别名。
- 命名：组件/接口/类型 `PascalCase`，函数/变量 `camelCase`，顶层常量与消息标识符 `UPPER_SNAKE_CASE`（如 `REQUEST_REPLACEMENTS_MESSAGE`）；注入的 DOM 类名/ID/data 属性加 `careless-translate-` 前缀。
- 领域契约用 `interface` + 字符串字面量联合；不受信输入用 `unknown` + 守卫收窄；避免 `any`；返回默认值或持久化设置时克隆可变对象。

### 示例（节选自 src/config/storage.ts）

```typescript
export async function updateSettings(
  partialSettings: Partial<ExtensionSettings>,
): Promise<ExtensionSettings> {
  const currentSettings: ExtensionSettings = await loadSettings();
  const nextSettings: ExtensionSettings = {
    ...currentSettings,
    ...partialSettings,
    domainBlacklist: partialSettings.domainBlacklist ?? currentSettings.domainBlacklist,
  };

  await saveSettings(nextSettings);

  return nextSettings;
}
```

## 设计规范

- 所有 UI 页面统一使用新粗野主义（neobrutalism）设计风格：3px 粗墨描边、无模糊偏移硬投影、高饱和撞色块、大号粗体无衬线字、hover 抬起 / active 回压的位移反馈。
- 视觉实现必须复用 `src/ui/brutalism.css` 的设计令牌（色板、描边、投影、焦点环、字体），不新造色值；新控件先看令牌里有没有可复用的类。
- 设计基准是 OpenDesign 产出的原型快照 `docs/prototypes/cuixin-translate-ui.html`（popup 与 options 两页）。做新的 UI 或调整布局前，先对照该原型；原型未覆盖的新页面/新控件，按同一令牌体系延伸，不要引入别的风格。

## 架构预期

- 模型调用、缓存、请求协调只放 `src/background/`；内容脚本只做 DOM 扫描、替换、还原和消息驱动的页面更新。
- 消息载荷与守卫放 `src/shared/message.ts`；领域契约放 `src/domain/types.ts`。
- 持久化设置存 `chrome.storage.local`，保留便于测试的内存回退（见 `src/config/storage.ts`）。
- popup 即时生效：每次更改经 `updateSettings` 立即持久化，页面模式经 `broadcastSetPageMode` 广播；options 是草稿/保存状态机（取消更改回滚到已存配置）。

## 错误处理与 DOM 安全

- 上游 API/解析契约失败抛 `Error`；异步边界（消息路由器）捕获并转为安全响应载荷；核心流程不静默吞错。
- 格式错误的 LLM 输出清理为空替换列表，不让页面崩溃；DOM 操作"失败开放"：无法安全替换时保持原文。
- 禁止 `innerHTML` 重写内容；用 `Text`/`TreeWalker`/`DocumentFragment`/`textContent`/`dataset`；保留 DOM 层级；跳过 `a`/`code`/`input`/`pre`/`script`/`style`/`textarea`/隐藏/`contenteditable` 区域；替换按"最长匹配优先"；悬浮提示用专用宿主 + `ShadowRoot` 隔离。

## 测试约定

- 单元与组件测试放 `tests/unit/`，浏览器流程放 `tests/e2e/`；`describe`/`it` 命名聚焦行为。
- DOM/React 测试加 `// @vitest-environment jsdom`；用 `@testing-library/react` + `@testing-library/jest-dom`；模块初始化顺序重要时用 `vi.mock` + `vi.hoisted`。
- popup 控件断言用角色查询（`role="switch"`、`role="radiogroup"`/`radio`、`aria-checked`），不要依赖原生 checkbox/select 形态。
- E2E 拦截模型端点，不调用真实外部 API。

## OpenSpec 工作流

- 规划变更用 `openspec` CLI（schema: spec-driven）：`openspec new change` → 依次写 proposal/specs/design/tasks → `/opsx-apply` 实施 → `/opsx-archive` 归档（归档前同步 delta 到 `openspec/specs/` 主 spec）。
- 行为级改动应同步更新 `openspec/specs/` 对应能力的 spec。

## 文档与代理行为

- 与用户沟通、文档正文使用中文；提交信息遵循 Conventional Commits（type/scope 英文，描述中文）。
- 新计划放 `docs/plans/`；设计原型快照放 `docs/prototypes/`。
- 未实际运行命令，不得声称 lint/测试通过。

## Boundaries

- ✅ **Always do:** 提交前跑 `pnpm exec tsc --noEmit` 与相关测试；保持架构边界（模型调用不下沉内容脚本）；匹配周围文件既有风格。
- ⚠️ **Ask first:** 新增依赖；改 `src/shared/message.ts` 消息契约或 `src/domain/types.ts` 领域类型；改清单/入口点结构；改 `src/ui/brutalism.css` 共享令牌。
- 🚫 **Never do:** 提交密钥或 API Key（Options 页的 API Key 只存浏览器本地）；用 `innerHTML` 重写文章内容；覆盖 `docs/prototypes/` 原型快照。
