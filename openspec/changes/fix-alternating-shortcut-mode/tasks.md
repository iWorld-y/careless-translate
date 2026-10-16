# Tasks

## 1. 固定交替与累计范围

- [x] 1.1 更新选区切换单测并实现固定交替，覆盖六次连续切换、偶数轮次新框选和还原后重新框选；验证 `tests/unit/selection-trigger.test.ts` 对应用例通过。
- [x] 1.2 将动态节点绑定到同一协调对象，补充动态段落累计与原文模式不自动换词的单测，同步 `AGENTS.md` 当前行为；验证动态内容相关单测通过。

## 2. 异步显示意图

- [x] 2.1 为换词和重显增加响应失效判断，立即清除还原后的加载提示，并串联后续换词意图；验证慢请求期间第二次按键保持原文、第三次重显及第四次还原的单测通过。

## 3. 集成验证

- [x] 3.1 扩展现有 Playwright 用例验证新框选、动态内容和连续按键，全部拦截模型端点；验证对应扩展 E2E 通过且缓存重显不增加模型请求。
- [x] 3.2 同步主能力规范并核对最终差异；验证 TypeScript、相关 Vitest、生产构建及 OpenSpec 严格校验通过，记录实际命令和结果。

## 验证记录

- `pnpm exec tsc --noEmit`：通过。
- `pnpm exec vitest run tests/unit/selection-trigger.test.ts tests/unit/replacement-controller.test.ts tests/unit/mutation-observer.test.ts tests/unit/selection-collector.test.ts tests/unit/replacement-engine.test.ts tests/unit/restore-manager.test.ts`：6 个文件、45 条测试通过。
- `CHROMIUM_PATH='/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge' pnpm exec playwright test tests/e2e/replacement.spec.ts`：1 条扩展集成测试通过，覆盖 14 次切换、动态段落及慢请求；包含生产构建，模型端点全部拦截。默认启动因缺少 Playwright Chromium 未能执行，改用独立 Edge 临时配置后通过。
- `pnpm exec openspec validate fix-alternating-shortcut-mode --strict`：通过。
- `pnpm exec openspec validate --specs --strict`：5 项主规范全部通过。
- `git diff --check`：通过。
