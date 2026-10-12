# Proposal

## Why

当前 popup 与 options 页面的视觉是临时拼凑的（popup 是无样式的原生控件，options 是一套柔和渐变卡片风格），与产品"混合阅读学习工具"的定位不匹配，两页之间也缺乏统一的视觉语言。已有一份用户确认的 neobrutalism（新粗野主义）设计原型（OpenDesign 项目 translate-5bef，`cuixin-translate-ui.html`），需要把该设计落到扩展代码中，统一两个页面的视觉体系。

## What Changes

- 为 popup 与 options 建立共享的 neobrutalism 设计令牌（色板、3px 粗描边、无模糊硬投影、焦点环等）
- 重构 popup UI：混合模式 checkbox 改为大号 toggle 开关，难度（基础/进阶/高级/专业）与密度（低/中/高）select 改为 segmented control，原文模式改为满宽警示按钮，底部标注"更改即时生效，无需保存"
- 重构 options UI：品牌顶栏（"Aa" 字标块）、Section 01 API 配置（API Key 显示/隐藏切换、Endpoint、模型 datalist）、Section 02 黑名单 textarea、sticky footer 保存栏（状态文案 + 取消/保存按钮）
- 保留全部现有功能逻辑与消息流，仅做视觉与交互形态重构，不改变任何设置项的存储结构

## Capabilities

### New Capabilities

- `popup-ui`: popup 弹窗的界面行为：混合模式开关、难度与密度选择、原文模式按钮的交互形态与即时生效语义
- `options-ui`: options 设置页的界面行为：API 配置表单、黑名单编辑、保存栏状态反馈的交互形态

### Modified Capabilities

<!-- 项目尚无任何已归档 spec，无需修改既有能力 -->

## Impact

- `entrypoints/popup/App.tsx`：结构重写（toggle / segmented control），`handleChange` 即时保存逻辑不变
- `entrypoints/popup/index.html` 或新增 `popup.css`：popup 目前无样式文件，需新增
- `entrypoints/options/App.tsx`：类名与结构按原型调整，保存/重置/状态机逻辑不变
- `entrypoints/options/app.css`：令牌与样式整体替换为 neobrutalism 体系
- `tests/unit/options-form.test.tsx` 等现有 UI 测试：需随结构变化同步更新
- 不改动 `src/` 下的领域类型、存储、消息契约与内容脚本
