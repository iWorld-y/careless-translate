# Proposal

## Why

当前快捷键根据新选区和两份段落集合分别分流，重新框选后可能留下「页面已换词、切换状态仍为原文」的状态，反复按键也无法还原。用户需要同一页面内的有效 Option+A / Alt+A 按键固定交替显示换词和原文。

## What Changes

- **BREAKING**：取消新框选优先触发换词或局部还原的规则，改为奇数次有效按键换词、偶数次有效按键统一还原。
- 保留段落级框选和范围累计。换词轮次处理新框选，并从缓存重显已有段落；还原轮次不受新选区影响。
- 混合模式下自动处理的动态段落加入同一范围，原文模式下不自动换词。
- 还原立即阻止尚未完成的响应改写正文，连续按键保留最终显示意图。
- 保留无选区且无记忆时不动作、重显只读缓存、失败保持原文和原文逐字符恢复的约束。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

- `selection-replacement`：定义固定交替、累计范围、动态段落和异步响应的显示规则。

## Impact

涉及 `src/content/selection-trigger.ts`、`src/content/replacement-controller.ts`、内容入口的调用绑定，以及对应单测、扩展 E2E 和行为规范。不新增依赖，不修改消息契约、领域类型、清单结构或共享 UI 令牌。
