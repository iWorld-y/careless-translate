# options-ui Specification

## Purpose

定义 options 设置页的界面行为：API 配置表单、域名黑名单编辑、底部保存栏的状态反馈，以新粗野主义风格呈现，保存与重置语义与现有实现保持一致。

## Requirements

### Requirement: 品牌顶栏

options 页面 SHALL 展示包含 "Aa" 字标块与「粗心 Translate」标题的品牌顶栏。

#### Scenario: 打开设置页

- **WHEN** 用户打开 options 设置页
- **THEN** 页面顶部呈现 "Aa" 字标与产品标题组成的品牌区

### Requirement: API 配置表单

options 页面 SHALL 提供 API Key、LLM Endpoint、模型三个输入项。API Key SHALL 以密码形态显示，并提供「显示/隐藏」切换；模型输入 SHALL 提供建议列表（至少包含 gpt-4o-mini、gpt-4o、claude-3-7-sonnet、gemini-2.5-pro）。

#### Scenario: 切换 API Key 可见性

- **WHEN** 用户点击 API Key 输入框旁的「显示」按钮
- **THEN** 输入框切换为明文显示，按钮文案变为「隐藏」；再次点击则恢复密码形态

#### Scenario: 从建议列表选择模型

- **WHEN** 用户在模型输入框中触发建议列表并选择某一项
- **THEN** 模型输入框的值更新为所选项

### Requirement: 黑名单编辑

options 页面 SHALL 提供多行文本域编辑域名黑名单，每行一个域名，并 SHALL 展示说明文案「每行一个域名。出现在这里的站点不会自动插入英文替换词。」。

#### Scenario: 编辑黑名单

- **WHEN** 用户在黑名单文本域中输入或删除域名行
- **THEN** 草稿中的 domainBlacklist 列表按非空行更新，且空行与首尾空白被忽略

### Requirement: 保存栏状态反馈

options 页面 SHALL 在底部固定保存栏中展示当前状态文案，并 SHALL 提供「取消更改」与「保存设置」两个操作按钮。状态文案 SHALL 覆盖：保存中（「正在保存更改...」）、保存成功（「设置已保存」）、保存失败（「保存失败，请重试」）、有未保存修改（「你有未保存的修改」）、无修改（「当前配置已同步」）。

#### Scenario: 有未保存修改

- **WHEN** 用户修改任意表单项且尚未保存
- **THEN** 保存栏展示「你有未保存的修改」，且「取消更改」与「保存设置」按钮变为可用

#### Scenario: 保存成功

- **WHEN** 用户点击「保存设置」且保存成功
- **THEN** 保存栏展示「设置已保存」，表单草稿与已保存配置一致，两个按钮回到禁用态

#### Scenario: 取消更改

- **WHEN** 用户在有未保存修改时点击「取消更改」
- **THEN** 表单恢复为最近一次已保存的配置，未保存修改提示消失

#### Scenario: 保存失败

- **WHEN** 保存操作发生错误
- **THEN** 保存栏展示「保存失败，请重试」，已保存配置保持不变

#### Scenario: 保存期间禁用编辑

- **WHEN** 保存操作正在进行中
- **THEN** 所有表单项与操作按钮不可交互
