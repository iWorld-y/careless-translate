# Proposal

## Why

当前 options 设置页的装饰层（hero 区、"PRO FLOW" 渐变展示卡）占掉首屏大部分空间，说明文案自说自话，真正的设置项被淹没；黑名单是裸多行文本域，Endpoint 填错不会被察觉。设计评审（`designs/options-redesign/`）已选定方案 B（分组卡片紧凑布局），本次按该方案落地。

## What Changes

- 删除 hero 展示区与 "PRO FLOW" 装饰卡，页面直接进入设置项；品牌顶栏保留并追加版本号标注。
- 设置项重组为两张分组卡片：「01 模型服务」「02 站点黑名单」，卡片头右侧带一句说明。
- 新增服务商预设（OpenAI / LongCat）：一键填入 Endpoint 与模型，预设清单与 `wxt.config.ts` 的 `host_permissions` 白名单一致。
- 新增连接测试：点击后向当前 Endpoint 发起一次最小请求，行内展示成功/失败反馈（成功、401 无效 Key、请求失败三类文案）。
- Endpoint 与模型并排为双列网格，压缩卡片高度；API Key 保持密码形态与显示/隐藏切换。
- 黑名单编辑从多行文本域改为标签式输入：回车或逗号添加、点 × 移除、Backspace 删除末尾标签、失焦自动提交；域名在添加时做小写化与协议/路径剥离清洗。
- 底部保存栏语义不变（草稿/保存状态机、取消回滚），仅移入分组卡片之后的 sticky footer，移除 hero 与展示卡对应的状态文案场景。

## Capabilities

### New Capabilities

（无）

### Modified Capabilities

- `options-ui`: 布局从「顶栏 + 平铺 section + 展示卡」改为「品牌顶栏 + 分组卡片 + sticky footer」；新增服务商预设与连接测试要求；黑名单编辑从多行文本域改为标签式输入并调整对应场景；删除 hero 与展示卡相关要求；保存栏状态文案集合收敛（移除「当前配置已同步」）。

## Impact

- `entrypoints/options/App.tsx`：整页重构（信息架构、控件、状态机扩展）。
- `entrypoints/options/app.css`：分组卡片、预设按钮、标签输入、内联测试条样式（复用 `src/ui/brutalism.css` 令牌）。
- `src/background/message-router.ts` 或新增后台处理：连接测试消息（若走消息路由则需动 `src/shared/message.ts`，属于 Ask first 边界，本变更已获用户批准方向，实施时在 design 中确认契约形态）。
- `src/llm/client.ts`：新增最小连接测试请求函数。
- `wxt.config.ts`：无改动（预设端点必须落在现有 host_permissions 内）。
- 测试：`tests/unit/options-form.test.tsx` 大幅更新，可能新增连接测试与预设的测试文件。
- 设计参照：`designs/options-redesign/variant-b.jsx`（交互与布局基准）。
