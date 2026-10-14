# Tasks

## 1. 原型快照与令牌基础

- [x] 1.1 从 OpenDesign 项目 `translate-5bef` 取回 `cuixin-translate-ui.html` 源码，存为 `docs/prototypes/cuixin-translate-ui.html` 快照，验证文件存在且包含 popup 与 options 两个 section
- [x] 1.2 新建 `src/ui/brutalism.css`：定义共享设计令牌（--brutal-bg 暖黄、--brutal-accent 橙红、--brutal-ink 墨色、3px 描边、无模糊硬投影、焦点环）及通用控件类（brutal-toggle、brutal-segment、brutal-button、brutal-input），验证 `pnpm build` 下 CSS 无报错

## 2. popup 重构

- [x] 2.1 重写 `entrypoints/popup/App.tsx`：混合模式改为 `role="switch"` + `aria-checked` 的大号 toggle，状态标注「开 · 插入英文词 / 关 · 已还原原文」，持久化与 `broadcastSetPageMode` 逻辑不变，验证 `pnpm exec tsc --noEmit` 通过
- [x] 2.2 实现难度（基础/进阶/高级/专业）与密度（低/中/高）segmented control（`role="radiogroup"` + button + `aria-checked`），选中即调 `updateSettings` 持久化，验证类型检查通过
- [x] 2.3 实现满宽「原文模式」按钮（点击保存 enabled=false 并广播 original）与「更改即时生效，无需保存」提示区，验证类型检查通过
- [x] 2.4 新建 `entrypoints/popup/popup.css`，引入 `src/ui/brutalism.css` 并按原型完成 popup 布局（380px 宽、投影不溢出），验证 `pnpm build` 产物中样式生效
- [x] 2.5 新建 `tests/unit/popup-app.test.tsx`：覆盖 toggle 切换持久化、难度/密度分段选择持久化、原文模式按钮广播 original，验证 `pnpm exec vitest run tests/unit/popup-app.test.tsx` 通过

## 3. options 换肤

- [x] 3.1 重写 `entrypoints/options/app.css` 为 neobrutalism 令牌体系，保留现有类名与 DOM 结构，按原型完成顶栏（"Aa" 字标）、Section 01/02、sticky footer 视觉，验证 `pnpm build` 通过
- [x] 3.2 为 API Key 显示/隐藏按钮、取消/保存按钮对齐原型视觉与 hover/active 位移反馈，验证浏览器加载产物后交互反馈可见
- [x] 3.3 更新 `tests/unit/options-form.test.tsx` 中受控件形态影响的查询（如有），保持行为断言（状态文案、保存/重置语义）不变，验证 `pnpm exec vitest run tests/unit/options-form.test.tsx` 通过

## 4. 集成验证

- [x] 4.1 运行 `pnpm exec tsc --noEmit` 与 `pnpm test` 全量通过
- [x] 4.2 运行 `pnpm build`，在 Chrome 加载 `.output/chrome-mv3` 人工核对 popup 与 options 两页视觉与原型一致、无横向溢出，且 popup 各控件更改即时生效
