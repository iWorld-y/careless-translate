# Proposal

## Why

两阶段换词的后台缓存只覆盖阶段一（选词规划），阶段二（逐段确认）的结果不缓存，导致还原后重新换词仍然逐段调用模型。同时选区切换是"记忆区域"级别的翻转，用户需要的是累积式工作流：逐段换词、一次全部复原、再从缓存一键重显，全程零模型调用。

## What Changes

- **BREAKING**（消息与缓存行为变更，外部可见）：
  - 后台确认结果按"段落原文 + 模型"写入缓存，重复换词不再调用确认模型。
  - 选词规划缓存键从段落序号 ID 改为段落原文寻址，修复单独框选不同段落时 `p-001` 序号撞键、错用他人选词结果的问题。
  - Alt+A 选区状态机改为累积式：框选新段落按键换词并累积；无新框选按键先全部复原之前已换段落；再按键从缓存重显；之后无新框选就在「全部复原 / 全部重显」间翻转。
  - 新增一个「重显」消息路径：内容脚本把待重显段落发后台，后台命中确认缓存直接返回替换结果，未命中的段落跳过（不调模型）。

## Capabilities

### New Capabilities

- `replacement-cache`：后台词汇缓存行为——缓存键寻址方式（站点 + 模型 + 段落原文）、确认结果缓存、重显请求只回缓存不发模型。

### Modified Capabilities

- `selection-replacement`：Alt+A 状态机从"记忆区域翻转"改为"累积换词 + 全复原/重显切换"，重新框选不再自动还原旧区域。

## Impact

- `src/background/cache-repository.ts`：缓存键与缓存内容结构（新增确认结果）。
- `src/background/replacement-service.ts`：确认结果写缓存、重显请求走缓存路径。
- `src/shared/message.ts`：新增重显消息（消息契约变更，需按仓库约定先确认）。
- `src/content/selection-trigger.ts`、`src/content/replacement-controller.ts`：累积状态机与重显请求。
- 测试：`tests/unit/selection-trigger.test.ts`、`tests/unit/replacement-service.test.ts`、`tests/unit/replacement-controller.test.ts` 等需按新行为重写。
- 缓存仍是 service worker 内存 Map，浏览器回收后缓存清空（重显未命中时静默跳过），持久化不在本次范围。
