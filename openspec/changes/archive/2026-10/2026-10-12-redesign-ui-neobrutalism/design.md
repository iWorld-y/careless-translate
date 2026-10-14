# Design

## Context

两个入口页面的现状：

- `entrypoints/popup/App.tsx`：无任何样式文件，原生 checkbox 与 select，改动经 `updateSettings` 即时持久化，并经 `broadcastSetPageMode` 通知内容脚本。
- `entrypoints/options/App.tsx` + `app.css`：已有完整的草稿/保存状态机与柔和渐变卡片风格，结构较完整（顶栏、Section 01/02、sticky footer）。

设计基准是用户确认过的 OpenDesign 原型（项目 `translate-5bef`，`cuixin-translate-ui.html`），设计体系为 neobrutalism：暖黄纸面底、橙红强调色、深棕墨色描边、3px 粗边框、无模糊偏移硬投影、hover 位移反馈。原型地址在本机 OpenDesign 运行时内，实现前需先取回其源码作为视觉参照。

## Goals / Non-Goals

**Goals:**

- 建立一套两个页面共享的 neobrutalism CSS 令牌（色板、描边、投影、焦点环）
- popup 按原型重构为：大号 toggle、两组 segmented control、满宽原文模式按钮
- options 按原型替换视觉层，保留现有信息架构与状态机语义
- 现有单元测试语义保持通过（控件形态变了，但行为断言可映射）

**Non-Goals:**

- 不改设置项的存储结构、消息契约（`src/shared/message.ts`）、领域类型
- 不改内容脚本、后台逻辑、模型调用
- 不引入组件库或 CSS 框架（如 Tailwind），纯手写 CSS
- 不做暗色主题

## Decisions

1. **令牌放共享 CSS 文件，各入口分别引入**
   新建 `src/ui/brutalism.css`（令牌 + 通用控件类：toggle、segmented、按钮、输入框），popup 与 options 通过各自的入口 CSS 引入。备选方案是每页复制一份令牌，被否决，因为两页必须共享同一套色板，复制会漂移。WXT 入口支持在入口 CSS 中 `@import` 相对路径文件。
2. **popup 用 button + aria 实现开关，不用原生 checkbox**
   原型的大号 toggle 在原生 checkbox 上做样式需要大量 hack；用 `role="switch"` + `aria-checked` 的 button 语义更直接，jsdom 测试也更好写。segmented control 用 `role="radiogroup"` 内多个 button（`aria-checked` 标注选中段），而非原生 radio，理由同上。
3. **options 保留现有类名体系，只换皮肤**
   options 的 `options-page__*` / `options-field__*` 类名结构已与 App.tsx 耦合且测试依赖其文本语义，重写类名收益低。做法是保留类名与 DOM 结构，重写 `app.css` 为 neobrutalism 令牌，仅对 toggle 等新控件追加少量类。popup 则是全新结构，直接按原型写。
4. **状态文案与原型对齐，不新增状态**
   options 的五种保存状态文案已存在且合理，原型只是换了视觉呈现，不引入新状态。popup 新增「更改即时生效，无需保存」与版本号静态文案。
5. **测试策略：行为断言迁移而非删除**
   `tests/unit/options-form.test.tsx` 等现有测试中依赖控件类型的查询（如 `getByLabelText` + checkbox）需改为对应新控件的角色/文本查询；断言的持久化与状态文案行为不变。popup 目前无测试，按 AGENTS.md 约定补最小行为测试（开关持久化 + 广播、分段选择持久化）。

## Risks / Trade-offs

- [手写 toggle/radiogroup 的可访问性回归] → 用原生语义属性（`role`/`aria-checked`/`aria-label`），并保留 `:focus-visible` 焦点环；popup 测试覆盖 aria 状态切换。
- [options 类名保留导致 CSS 与原型存在细节差异] → 以令牌（颜色、描边、投影）一致为先，局部布局差异可接受；如后续要像素级对齐再迭代。
- [OpenDesign 原型在本机运行时内，重启后链接失效] → 实现任务第一步先取回原型源码并存入 `docs/`（原型快照），后续步骤只依赖快照。
- [硬投影在 380px popup 内易触发溢出] → popup 容器预留投影空间（padding + 负 margin 组合），并固定 `overflow-x: hidden`。

## Migration Plan

纯前端视觉重构，无数据迁移。实现全部在 `entrypoints/` 与 `src/ui/`、`tests/unit/` 内，按任务清单逐页落地；任一时刻可回滚（git revert 单提交或按页独立提交）。验证走仓库既有关卡：`pnpm exec tsc --noEmit`、`pnpm test`，最后 `pnpm build` 产物加载到 Chrome 人工核对两页视觉。

## Open Questions

无。
