# popup-ui Specification

## Purpose

定义 popup 弹窗的界面行为：混合模式开关、原文模式按钮以新粗野主义风格的交互形态呈现，且所有更改即时生效，无需保存操作。

## Requirements

### Requirement: 混合模式开关

popup SHALL 以大号 toggle 开关呈现混合模式（enabled）状态，开关旁 SHALL 标注当前状态文案：开启时为「开 · 插入英文词」，关闭时为「关 · 已还原原文」。

#### Scenario: 切换混合模式

- **WHEN** 用户点击混合模式 toggle
- **THEN** enabled 设置立即持久化保存，且状态标注文案随之切换

#### Scenario: 开关联动页面模式广播

- **WHEN** 用户将混合模式切换到开启状态
- **THEN** 扩展向内容脚本广播 mixed 页面模式；切换到关闭状态时广播 original 页面模式

### Requirement: 原文模式按钮

popup SHALL 提供满宽的「原文模式」按钮，点击后 SHALL 关闭混合模式并向内容脚本广播 original 页面模式。

#### Scenario: 点击原文模式

- **WHEN** 用户点击「原文模式」按钮
- **THEN** enabled 设置保存为 false，混合模式 toggle 同步呈现关闭态，且本页广播 original 页面模式

### Requirement: popup 即时生效语义

popup 中的任何设置更改 SHALL 立即保存，页面 SHALL 不提供保存按钮，并 SHALL 展示「更改即时生效，无需保存」的提示文案。

#### Scenario: 无保存按钮

- **WHEN** 用户在 popup 中更改任意设置
- **THEN** 更改已即时保存，页面上不存在保存或取消按钮
