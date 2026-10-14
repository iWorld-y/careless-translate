# Design

## Context

- 现有实现：`entrypoints/options/App.tsx`（草稿/保存状态机 + 三个输入项 + 黑名单 textarea + hero/展示卡装饰层），样式在 `entrypoints/options/app.css`。
- 交互与视觉基准：`designs/options-redesign/variant-b.jsx`（方案 B 原型，已经用户确认）。所有色值、描边、投影从 `src/ui/brutalism.css` 令牌取，不新造。
- 连接测试需要网络请求：网络调用按架构约定只能放 `src/background/`；渲染层经消息契约调用。
- `src/shared/message.ts` 与 `src/domain/types.ts` 属于仓库 "Ask first" 边界；本次新增消息属于契约变更，用户已通过选定方案 B 批准该方向，实施时按最小改动执行。

## Goals / Non-Goals

**Goals:**
- options 页信息架构对齐方案 B：顶栏 → 01 模型服务卡片 → 02 站点黑名单卡片 → sticky 保存栏。
- 服务商预设、连接测试、标签化黑名单三项新交互可工作且可测。
- 保持既有草稿/保存语义与 `ExtensionSettings` 存储结构完全兼容。

**Non-Goals:**
- 不改 popup 与 content script；不改 `ExtensionSettings` 字段结构（黑名单仍是 `string[]`）。
- 不做服务商预设的增删管理（内置两个常量即可）。
- 不做连接测试结果的持久化或自动重试。
- 不引入新 npm 依赖。

## Decisions

1. **连接测试走 background 消息**：新增 `TEST_CONNECTION_MESSAGE`（`src/shared/message.ts`），payload 为 `{ apiEndpoint, apiKey, model }`；`message-router.ts` 注册处理器，调用 `src/llm/client.ts` 新增的 `testConnection()`（发送一个 `max_tokens: 8` 的最小补全请求，复用现有 OpenAI 响应解析），返回 `{ ok: true } | { ok: false, error }`。
   - 备选：直接在 options 页 fetch。被否——违反"模型调用不下沉 UI"的架构约定，且 host_permissions 已覆盖 background 的跨域。
   - 鉴权失败的细分（401 vs 其他）：background 按 HTTP 状态码映射为 `invalid-key` / `unreachable` 两类错误码返回，渲染层映射文案，契约里不放中文。

2. **服务商预设作为常量放渲染层**：`PROVIDER_PRESETS` 定义在 `entrypoints/options/` 内（名字与端点清单对齐 `wxt.config.ts`）。它是 UI 便利层而非领域契约，不值得进 `domain/`。测试断言预设端点 ⊆ host_permissions 白名单，防止未来漂移。

3. **黑名单标签输入独立组件**：新建 `entrypoints/options/DomainTagInput.tsx`（受控组件，props: `domains` + `onChange`），清洗规则（小写、剥协议/路径）放组件内纯函数并单独导出以便单测。提交键位：Enter 与 `,` 提交、空值 Backspace 删末尾、blur 提交。

4. **样式组织**：`app.css` 继续以 `@import "../../src/ui/brutalism.css"` 开头，新增 `.b-card*`、`.b-field*`、`.b-preset`、`.domain-tag*`、`.b-test*` 类段；沿用 3px 描边 + 硬投影 + hover 抬起语言，不新增 CSS 变量。

5. **状态机沿用现有形态**：保留 `savedSettings/draftSettings/saveState` 三态与 `areSettingsEqual` 全字段比较，仅新增连接测试的 `testState/testMessage` 独立 state（不进 settings 草稿）。预设选中态由 `draft.apiEndpoint` 派生（`PROVIDER_PRESETS.find(...)?.id ?? null`），不设独立 state——取消回滚时自动跟随，避免原型阶段出现过的"高亮不回滚"bug。

## Risks / Trade-offs

- [连接测试消耗真实 API 配额] → 最小请求（`max_tokens: 8`）+ 仅用户手动触发；不做自动测试。
- [预设清单与 host_permissions 漂移] → 单元测试断言包含关系；`wxt.config.ts` 改动时测试会失败提示。
- [标签输入与 textarea 的输入习惯差异] → 保留 blur 自动提交与 Backspace 删除，降低迁移成本；`domainBlacklist` 存储结构不变，老数据无缝。
- [message.ts 契约变更] → 严格追加新常量与守卫，不动既有三个消息；`isTestConnectionMessage` 遵循现有 `unknown + 守卫` 模式。

## Migration Plan

纯前端页面重构 + 追加式消息契约，无数据迁移。回滚 = revert 提交；`chrome.storage.local` 中 `settings` 键结构不变，老版本代码可直接读回。

## Open Questions

（无——消息契约形态已在决策 1 中锁定。）
