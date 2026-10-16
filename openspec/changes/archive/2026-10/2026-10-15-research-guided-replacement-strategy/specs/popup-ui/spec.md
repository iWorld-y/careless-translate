# Spec Delta: popup-ui

## REMOVED Requirements

### Requirement: 难度与密度的分段选择

**Reason**: 文献结论（约 1% 低密度、可猜性门槛保守）表明难度与密度应由插件内置而非用户手动调节；popup 面板移除难度与密度两个分段选择控件，减少用户决策负担。

**Migration**: 难度改为内部固定值；密度由文档级词汇规划器按量化上限控制（见 `replacement-planning` 能力）。旧存储中的 difficulty/density 字段被读取时忽略，不再写入。
