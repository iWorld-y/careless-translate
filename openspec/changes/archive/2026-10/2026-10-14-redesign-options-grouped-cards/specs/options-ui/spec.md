# Spec Delta

## ADDED Requirements

### Requirement: 分组卡片布局

options 页面 SHALL 将设置项组织为两张带编号的分组卡片：「01 模型服务」与「02 站点黑名单」。每张卡片头 SHALL 展示编号、卡片标题与一句话说明；页面底部 SHALL 以 sticky footer 呈现保存栏。页面 SHALL NOT 包含与设置操作无关的装饰性区块。

#### Scenario: 卡片结构

- **WHEN** 用户打开 options 设置页
- **THEN** 页面正文恰好呈现「01 模型服务」与「02 站点黑名单」两张分组卡片，底部为固定保存栏

#### Scenario: 保存栏随页面滚动保持可见

- **WHEN** 设置内容超出视口高度且用户滚动到页面中部
- **THEN** 保存栏仍然固定显示在视口底部

### Requirement: 连接测试

「模型服务」卡片 SHALL 提供「测试连接」按钮。点击后 SHALL 基于当前 Endpoint 与已存 API Key 发起一次最小模型请求，并在按钮旁行内展示结果文案：测试中展示「正在连接…」；成功展示「连接成功 · 模型可用」；因鉴权失败展示含「API Key 无效或没有权限」的文案；因地址不可达或不在允许列表展示含「请求失败」的文案。结果文案区域 SHALL 通过 aria-live 播报。

#### Scenario: 测试成功

- **WHEN** 用户在配置有效的 Endpoint 上点击「测试连接」
- **THEN** 按钮旁先展示「正在连接…」，随后展示「连接成功 · 模型可用」

#### Scenario: 测试失败

- **WHEN** 用户在鉴权无效或地址不可达的配置上点击「测试连接」
- **THEN** 按钮旁展示对应的失败原因文案，且已保存配置不受影响

#### Scenario: 测试期间按钮禁用

- **WHEN** 连接测试正在进行中
- **THEN** 「测试连接」按钮不可重复点击

### Requirement: 模型输入

「模型服务」卡片 SHALL 提供模型输入项，模型输入 SHALL 提供建议列表（至少包含 gpt-4o-mini、gpt-4o、claude-3-7-sonnet、gemini-2.5-pro），且与 Endpoint 在同一卡片内并排呈现。

#### Scenario: 从建议列表选择模型

- **WHEN** 用户在模型输入框中触发建议列表并选择某一项
- **THEN** 模型输入框的值更新为所选项

## MODIFIED Requirements

### Requirement: 品牌顶栏

options 页面 SHALL 展示包含 "Aa" 字标块与「粗心 Translate 设置」标题的品牌顶栏，顶栏 SHALL 展示副标题「模型服务 · 站点黑名单」与扩展版本号标注，且顶栏为页面的唯一标题区（不得包含 hero 宣传区或装饰性展示卡）。

#### Scenario: 打开设置页

- **WHEN** 用户打开 options 设置页
- **THEN** 页面顶部呈现 "Aa" 字标、「粗心 Translate 设置」标题、副标题与版本号标注，其下直接是设置内容

### Requirement: API 配置表单

「模型服务」卡片 SHALL 提供 API Key 与 LLM Endpoint 两个独立输入项，以及服务商预设按钮组。API Key SHALL 以密码形态显示，并提供「显示/隐藏」切换。服务商预设按钮组 SHALL 至少包含 OpenAI 与 LongCat 两个预设，其端点 MUST 落在扩展清单 host_permissions 允许的域名内；点击预设 SHALL 同时填入该预设的 Endpoint 与模型值。

#### Scenario: 切换 API Key 可见性

- **WHEN** 用户点击 API Key 输入框旁的「显示」按钮
- **THEN** 输入框切换为明文显示，按钮文案变为「隐藏」；再次点击则恢复密码形态

#### Scenario: 应用服务商预设

- **WHEN** 用户点击某个服务商预设按钮
- **THEN** Endpoint 输入框更新为该预设端点，模型值更新为该预设推荐模型，该预设按钮呈现选中态

#### Scenario: 手动修改 Endpoint 后预设选中态

- **WHEN** 用户在应用预设后手动修改 Endpoint 输入框的值
- **THEN** Endpoint 值不再等于任何预设端点时，所有预设按钮均不呈现选中态

#### Scenario: 从建议列表选择模型

- **WHEN** 用户在模型输入框中触发建议列表并选择某一项
- **THEN** 模型输入框的值更新为所选项

### Requirement: 黑名单编辑

「站点黑名单」卡片 SHALL 提供标签式域名输入：已添加域名以标签呈现，每个标签带移除按钮；输入框支持回车或逗号提交新域名，Backspace 在输入为空时删除末尾标签，失焦时自动提交未提交内容。添加域名时 SHALL 做清洗：转小写、去除协议前缀与路径部分；重复域名与空值 SHALL 被忽略。卡片内 SHALL 展示说明文案「回车添加，点 × 移除」。

#### Scenario: 添加域名

- **WHEN** 用户在输入框输入 "https://Example.com/docs" 并回车
- **THEN** 黑名单新增标签 "example.com"，输入框清空

#### Scenario: 编辑黑名单

- **WHEN** 用户通过添加或移除标签改变黑名单内容
- **THEN** 草稿中的 domainBlacklist 列表同步更新，且空值与首尾空白被忽略

#### Scenario: 重复域名被忽略

- **WHEN** 用户添加已存在于黑名单中的域名
- **THEN** 不产生新标签，输入框清空

#### Scenario: 移除域名

- **WHEN** 用户点击某个域名标签上的移除按钮
- **THEN** 该标签从黑名单中消失

#### Scenario: Backspace 删除末尾标签

- **WHEN** 输入框为空且用户按 Backspace 键
- **THEN** 黑名单中最后一个域名被移除

#### Scenario: 失焦自动提交

- **WHEN** 输入框中存在未提交的域名内容且输入框失去焦点
- **THEN** 该内容按清洗规则提交为新标签

### Requirement: 保存栏状态反馈

options 页面 SHALL 在底部 sticky 保存栏中展示当前状态文案，并 SHALL 提供「取消更改」与「保存设置」两个操作按钮。状态文案 SHALL 覆盖：保存中（「正在保存更改…」）、保存成功（「设置已保存」）、保存失败（「保存失败，请重试」）、有未保存修改（「有未保存的修改」）。无未保存修改时 SHALL 展示「设置已保存」且两个按钮禁用。

#### Scenario: 有未保存修改

- **WHEN** 用户修改任意表单项且尚未保存
- **THEN** 保存栏展示「有未保存的修改」，且「取消更改」与「保存设置」按钮变为可用

#### Scenario: 保存成功

- **WHEN** 用户点击「保存设置」且保存成功
- **THEN** 保存栏展示「设置已保存」，表单草稿与已保存配置一致，两个按钮回到禁用态

#### Scenario: 取消更改

- **WHEN** 用户在有未保存修改时点击「取消更改」
- **THEN** 表单恢复为最近一次已保存的配置（含预设选中态），未保存修改提示消失，保存栏展示「设置已保存」

#### Scenario: 保存失败

- **WHEN** 保存操作发生错误
- **THEN** 保存栏展示「保存失败，请重试」，已保存配置保持不变

#### Scenario: 保存期间禁用编辑

- **WHEN** 保存操作正在进行中
- **THEN** 所有表单项与操作按钮不可交互

## REMOVED Requirements

### Requirement: 黑名单编辑（多行文本域形态）

**Reason**: 黑名单编辑已由标签式输入替代（见 MODIFIED「黑名单编辑」），多行文本域的交互形态与场景不再存在。

**Migration**: 已存的 domainBlacklist 数据结构（字符串数组）不变，页面渲染层从文本域切换为标签输入；用户无需迁移数据。

### Requirement: 展示卡装饰区

**Reason**: hero 区与 "PRO FLOW" 装饰展示卡被判定为干扰设置操作的无信息区块，方案 B 明确移除。

**Migration**: 无功能依赖；相关状态文案场景已并入「保存栏状态反馈」。
