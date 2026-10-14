# Spec Delta: selection-replacement

## MODIFIED Requirements

### Requirement: 框选后按键对选区段落换词

用户框选文字后按 Alt+A，内容脚本 SHALL 以选区涉及的段落容器为最小替换单位发起换词（框选仅覆盖段落一部分时，整段被替换），且 SHALL 在每个涉及的段落容器末尾展示加载动图，直到该段落替换完成或失败。换词请求 SHALL 由后台先做文档级词汇规划再逐段应用，请求载荷 SHALL 不携带难度与密度字段。

#### Scenario: 框选整段文字后按 Alt+A

- **WHEN** 用户框选一个完整段落后按 Alt+A
- **THEN** 该段落文本被替换为混合内容，加载动图在替换完成时消失

#### Scenario: 框选段落的一部分

- **WHEN** 用户框选某段落中间的半句话后按 Alt+A
- **THEN** 该段落整段参与换词，其余未被框选涉及的段落保持原样

#### Scenario: 换词请求失败

- **WHEN** 选区段落的换词请求失败（含词汇规划失败）
- **THEN** 该段落保持原文，加载动图消失，页面不崩溃

#### Scenario: 请求载荷不含难度与密度

- **WHEN** 内容脚本向后台发起换词请求
- **THEN** 请求载荷中不存在 difficulty 与 density 字段
