# Tasks

## 1. 消息契约与后台连接测试

- [x] 1.1 `src/shared/message.ts`：追加 `TEST_CONNECTION_MESSAGE` 常量、`TestConnectionMessage`（payload: `{ apiEndpoint, apiKey, model }`）、`TestConnectionResponse`（`{ ok: true } | { ok: false, errorCode: "invalid-key" | "unreachable", error: string }`）与 `isTestConnectionMessage` 守卫，不动既有消息。验证：`pnpm exec tsc --noEmit` 通过。
- [x] 1.2 `src/llm/client.ts`：新增 `testConnection(request)`，发送 `max_tokens: 8` 的最小 chat completion；按 HTTP 状态映射 `invalid-key`（401/403）与 `unreachable`（其余失败）。验证：新增 `tests/unit/llm-client.test.ts`（mock fetch 覆盖成功、401、5xx 三分支）通过。
- [ ] 1.3 `src/background/message-router.ts`：注册测试连接消息处理器，调用 `testConnection` 并安全响应。验证：单测覆盖路由分发（成功与失败路径）。

## 2. options 页重构（方案 B 布局）

- [x] 2.1 `entrypoints/options/App.tsx`：删除 hero 区与 "PRO FLOW" 展示卡；重组为品牌顶栏（标题/副标题/版本号）→「01 模型服务」卡片 →「02 站点黑名单」卡片 → sticky 保存栏；Endpoint 与模型并排双列。验证：`pnpm exec tsc --noEmit` 通过，页面打开无 console 错误。
- [x] 2.2 服务商预设：`PROVIDER_PRESETS` 常量（OpenAI / LongCat，端点与 `wxt.config.ts` host_permissions 对齐）、预设按钮组与点击填入逻辑；选中态从 `draft.apiEndpoint` 派生。验证：单测断言预设端点 ⊆ 白名单；点击预设后 endpoint/model 更新（组件测试）。
- [x] 2.3 连接测试 UI：卡片底部内联「测试连接」按钮 + aria-live 结果文案，状态映射（testing/成功/invalid-key/unreachable），测试中禁用按钮。验证：组件测试覆盖文案映射与禁用态。
- [x] 2.4 保存栏状态文案收敛为「正在保存更改…/设置已保存/保存失败，请重试/有未保存的修改」四态，保留草稿/取消回滚语义与保存期间禁用编辑。验证：更新 `tests/unit/options-form.test.tsx` 对应断言。

## 3. 黑名单标签输入

- [x] 3.1 新建 `entrypoints/options/DomainTagInput.tsx`：受控标签输入（Enter/`,` 提交、Backspace 删末尾、blur 提交、× 移除），清洗函数（小写、剥协议与路径）导出为纯函数。验证：新增 `tests/unit/domain-tag-input.test.tsx` 覆盖添加/去重/清洗/移除/Backspace/blur。
- [x] 3.2 App.tsx 接入 `DomainTagInput` 替换 textarea，接入说明文案「回车添加，点 × 移除」。验证：组件测试断言旧 textarea 不存在、标签渲染正确。

## 4. 样式

- [x] 4.1 `entrypoints/options/app.css`：新增分组卡片、预设按钮、标签输入、内联测试条、sticky footer 样式段，全部取值 `src/ui/brutalism.css` 令牌；删除 hero/展示卡样式。验证：目测对齐 `designs/options-redesign/预览-方向B-分组卡片.png`；`:root` 无新变量。

## 5. 回归验证

- [x] 5.1 全量验证：`pnpm exec tsc --noEmit` → `pnpm test` → `pnpm build` 全部通过。
- [x] 5.2 浏览器实测：加载 `.output/chrome-mv3`，走通「预设填入 → 测试连接 → 标签增删 → 保存/取消回滚」完整流程，确认与 `designs/options-redesign/variant-b.jsx` 原型行为一致。（真实扩展环境 + 内置浏览器 mock 环境双重验证；连接测试补充 10s 超时保护避免端点无响应时 UI 卡在「正在连接…」）
