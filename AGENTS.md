# Careless Translate 开发代理指南

粗心 Translate 是基于 WXT、Manifest V3、React 19 和 TypeScript 的浏览器扩展。用户框选中文后按 Option+A（macOS）或 Alt+A 触发段落换词，也可还原原文或从缓存重显英文词。

## 构建与运行

```bash
pnpm install          # 安装依赖，使用 pnpm 12
pnpm dev              # 启动 WXT 开发模式
pnpm build            # 生产构建，产物在 .output/chrome-mv3/
pnpm zip              # 生成扩展分发压缩包
```

依赖构建脚本的允许列表在 `pnpm-workspace.yaml`。本地调试时，在 Chrome 的 `chrome://extensions` 开启开发者模式，再加载已解压的 `.output/chrome-mv3/`。

## 测试与验证

仓库使用 Vitest 运行单元与组件测试，使用 Playwright 运行扩展 E2E。没有单独的 lint 脚本，静态检查使用 TypeScript。

```bash
pnpm exec tsc --noEmit
pnpm test
pnpm test:watch
pnpm exec vitest run tests/unit/parser.test.ts
pnpm exec vitest run tests/unit/parser.test.ts -t "drops invalid replacement items"
pnpm test:e2e
pnpm exec playwright test tests/e2e/replacement.spec.ts -g "replaces only the selected region"
```

E2E 用例会自行执行 `pnpm build`、加载扩展并拦截模型端点。首次运行前，用 `pnpm exec playwright install chromium` 安装浏览器；需要指定本地浏览器时设置 `CHROMIUM_PATH`。测试不得调用真实模型 API。

提交前先运行类型检查，再运行改动相关的 Vitest 文件。涉及选区、换词、还原或消息交互时运行对应 E2E；修改入口点、清单或打包逻辑后运行生产构建。只报告实际执行过的检查及结果。

- DOM 和 React 测试添加 `// @vitest-environment jsdom`，使用 `@testing-library/react` 与 `@testing-library/jest-dom`；需要控制模块初始化顺序时使用 `vi.mock` 和 `vi.hoisted`。
- UI 断言优先使用角色、可访问名称与 `aria-checked`，不依赖原生 checkbox 或 select 的外形。
- 测试名称描述可观察行为。替换引擎与选区逻辑的回归检查应覆盖区域范围、重复切换、原文恢复和缓存重显。

## 目录与职责

| 位置                                                  | 职责                                                         |
| ----------------------------------------------------- | ------------------------------------------------------------ |
| `entrypoints/background.ts`、`entrypoints/content.ts` | WXT 入口、消息注册与页面生命周期绑定                         |
| `entrypoints/popup/`、`entrypoints/options/`          | React 弹窗与设置页，各自保留页面样式                         |
| `src/background/`                                     | 消息路由、换词请求编排、模型调用协调和缓存                   |
| `src/llm/`                                            | Prompt 构建、HTTP 客户端与模型输出解析                       |
| `src/content/`                                        | 页面检测、文本扫描、选区触发、换词、还原、加载提示和悬浮提示 |
| `src/config/`                                         | 默认设置、存储、运行时诊断与版本读取                         |
| `src/domain/types.ts`、`src/shared/message.ts`        | 领域类型、运行时消息载荷及守卫                               |
| `src/ui/brutalism.css`                                | popup 与 options 共用的设计令牌和控件样式                    |
| `tests/unit/`、`tests/e2e/`                           | 单元与组件测试、浏览器扩展测试及页面夹具                     |
| `docs/`、`openspec/`                                  | 产品文档、计划、原型，以及行为规范和变更产物                 |

入口与编排层负责调度，具体逻辑放入独立模块或函数。模型调用与缓存由后台协调，内容脚本通过消息请求结果，不直接访问模型 API。

## 当前行为与架构约束

- 页面初次加载时不自动换词。首次有效框选后，Option/Alt+A 固定交替显示换词和原文；换词轮次处理新框选并重显已有范围，还原轮次不受新框选影响。混合显示期间自动换词的动态段落加入同一范围，原文显示期间不自动换词。选区行为主要在 `src/content/selection-trigger.ts`，DOM 请求与应用流程在 `src/content/replacement-controller.ts`。
- 后台换词分为词汇规划与段落确认两个阶段。当前缓存位于内存，按页面主机与模型分组，再用段落原文寻址；`reshow` 请求只能读取已确认结果，缓存未命中时跳过，不发起模型请求。
- 设置保存在 `chrome.storage.local`，保留无 Chrome 环境下的内存回退。当前设置已移除 `difficulty` 和 `density`，读取旧配置时会清理两个字段。
- popup 使用 `updateSettings` 即时持久化，并通过 `broadcastSetPageMode` 广播页面模式。options 区分草稿与已保存设置，取消更改恢复已存配置；连接测试使用当前草稿，不隐式保存。

## DOM 安全与错误处理

- 使用 `Text`、`TreeWalker`、`DocumentFragment`、`textContent` 和 `dataset` 操作内容，保留 DOM 层级。无法安全替换时保持原文，禁止使用 `innerHTML` 重写文章。
- 扫描时跳过 `a`、`code`、`input`、`pre`、`script`、`style`、`textarea`、隐藏和 `contenteditable` 区域。替换按最长匹配优先，避免重复处理已注入的片段。
- 相邻英文替换词之间，以及替换词与相邻汉字、拉丁字母或数字之间补空格；标点和已有空白旁不补。还原必须逐字符恢复原文，清除替换时新增的空格。悬浮提示使用专用宿主与 `ShadowRoot` 隔离。
- API 与协议失败抛出 `Error`，由消息路由等异步边界捕获并返回安全响应，保留诊断信息，不静默吞错。格式错误或无效的模型替换项清理为空列表；请求结束或失败后移除加载提示。

## 代码风格

- TypeScript 保持 `strict: true`。导出函数显式声明参数与返回类型，关键局部变量宜显式标注；领域契约使用 `interface` 与字符串字面量联合。不受信输入使用 `unknown` 和类型守卫，避免 `any`。
- 使用双引号、分号和多行对象或数组的尾随逗号。保留相对导入；导入按 Node 内置、外部包、内部模块分组，类型导入使用 `import type`，Node 内置模块添加 `node:` 前缀。
- 组件、接口和类型使用 `PascalCase`，函数与变量使用 `camelCase`，顶层常量和消息标识使用 `UPPER_SNAKE_CASE`。新注入的 DOM 名称使用 `careless-translate-` 前缀，并兼容现有标记。
- 保持改动范围与周围风格，注释简短说明用途或不直观的逻辑。复制设置与默认值时克隆可变成员，避免共享数组被意外修改。

以下示例来自 `entrypoints/options/App.tsx`：

```typescript
function cloneSettings(settings: ExtensionSettings): ExtensionSettings {
  return {
    ...settings,
    domainBlacklist: [...settings.domainBlacklist],
  };
}
```

## UI 设计

所有页面沿用新粗野主义（neobrutalism）风格，复用 `src/ui/brutalism.css` 的高饱和色板、3px 粗描边、无模糊硬投影、大号粗体无衬线字体与焦点环。保留 hover 抬起和 active 回压反馈，新控件先复用现有类，不自行新增色值。

新建 UI 或调整布局前，对照 `docs/prototypes/cuixin-translate-ui.html` 的设计基准及当前页面实现。原型未覆盖的控件沿用同一令牌体系，原型快照不得覆盖。

## 代码检索与文档流程

- 存在 `.codegraph/` 时，优先用 `codegraph explore "选区换词与缓存重显"` 理解调用关系，用 `codegraph node -f src/content/selection-trigger.ts` 读取代码。没有索引时跳过 CodeGraph，不自行建立索引。
- OpenSpec 使用 `spec-driven` schema。规划时先用 `openspec new change` 创建变更，再依次完成 proposal、specs、design、tasks；实现前核对主 spec 与活跃变更的 delta spec，确认源码和测试中的实际行为。
- 行为改动需要同步对应能力规范。归档前将 delta spec 同步到 `openspec/specs/`，再归档到 `openspec/changes/archive/`；不要把未完成的提案描述为已实现功能。
- 沟通与文档正文使用中文，保留格式要求的固定标题和标识符。计划放在 `docs/plans/`，原型快照放在 `docs/prototypes/`。提交遵循 Conventional Commits，type 与 scope 使用英文，描述使用中文，例如 `docs: 更新开发代理指南`。

## 操作边界

- ✅ **始终执行：** 保持后台与内容脚本的职责划分，先核对实现再修改；提交前运行类型检查与相关测试，明确报告未执行的验证。
- ⚠️ **先确认：** 新增依赖；修改 `src/shared/message.ts` 的消息契约或 `src/domain/types.ts` 的领域类型；修改清单或入口点结构；修改 `src/ui/brutalism.css` 的共享令牌。
- 🚫 **禁止：** 提交密钥或 API Key，API Key 只在浏览器本地持久化；使用 `innerHTML` 重写文章；覆盖 `docs/prototypes/` 原型快照。
