# 粗心 Translate MVP Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 交付一个可运行的浏览器插件 MVP，在中文网页正文中按用户设定的难度与密度，将部分中文词语替换为英文，并支持悬浮查看原词与一键恢复原文。

**Architecture:** 推荐使用 `WXT + React + TypeScript + Manifest V3`。`content script` 负责正文识别、文本节点扫描、替换渲染与恢复；`background service worker` 负责 LLM 请求转发、缓存与错误治理；`options/popup` 负责配置管理。替换逻辑坚持“只改 TextNode、不改 DOM 结构层级”的原则，通过 `TreeWalker + Range/DocumentFragment` 完成局部替换。

**Tech Stack:** WXT、TypeScript、React、Chrome Extension Manifest V3、Vitest、Playwright、`chrome.storage.local`、IndexedDB

---

## 1. 技术方案总览

### 1.1 推荐架构

推荐采用浏览器插件标准三层结构：

1. **Popup 页面**：承载总开关、难度、密度、当前页面快速开关。
2. **Options 页面**：承载 API Key、模型、域名黑名单、调试开关等相对持久配置。
3. **Background Service Worker**：统一处理 LLM 请求、缓存命中、限流、异常封装，避免在 `content script` 中直接暴露第三方调用细节。
4. **Content Script**：注入页面，识别正文容器、提取段落、请求替换映射、执行文本替换、渲染 tooltip、支持恢复与动态页面监听。

### 1.2 为什么选这套方案

- `WXT` 对 Manifest V3、开发调试、打包发布更友好，适合从 0 到 1 的浏览器插件项目。
- `React` 只用于 popup/options/tooltip 等插件 UI，页面正文替换仍由原生 DOM API 完成，避免 UI 框架侵入网页结构。
- `background` 统一处理网络与缓存，后续替换模型、增加多供应商支持时改动最小。
- `content script` 保持无状态或弱状态，只维护当前页面替换会话，便于恢复与重试。

### 1.3 备选方案对比

#### 方案 A：全部逻辑写在 content script

**优点：** 实现快，通信链路最短。

**缺点：** API Key 暴露面更大；缓存、限流、异常治理难做；多个页面标签页之间无法统一复用策略。

#### 方案 B：页面正文先整段翻译再重写 HTML

**优点：** 代码看似简单。

**缺点：** 极易破坏页面样式、事件绑定与可交互区域，不满足本项目核心约束。

#### 方案 C：推荐方案，分层处理

**优点：** 稳定性最好，符合 MVP 的长期演进方向。

**缺点：** 前期模块划分稍多，但复杂度可控。

结论：**采用方案 C。**

---

## 2. 模块拆分

### 2.1 目录建议

```text
entrypoints/
  background.ts
  content.ts
  popup/
    App.tsx
    main.tsx
  options/
    App.tsx
    main.tsx
src/
  config/
    defaults.ts
    storage.ts
  domain/
    types.ts
    replacement-plan.ts
  llm/
    prompt.ts
    client.ts
    parser.ts
  content/
    page-detector.ts
    text-node-scanner.ts
    paragraph-builder.ts
    replacement-engine.ts
    restore-manager.ts
    tooltip.ts
    mutation-observer.ts
  background/
    message-router.ts
    replacement-service.ts
    cache-repository.ts
  shared/
    message.ts
    logger.ts
    sanitizer.ts
tests/
  unit/
  e2e/
```

### 2.2 模块职责

- `page-detector.ts`：识别正文根节点，优先 `article/main/[role=main]`，其次回退到文本密度最高容器。
- `text-node-scanner.ts`：使用 `TreeWalker` 过滤可替换文本节点，跳过 `code/pre/input/textarea/script/style/a` 和 `contenteditable`。
- `paragraph-builder.ts`：按段落聚合文本，并记录文本节点与段落的映射关系。
- `replacement-engine.ts`：按返回映射在节点内替换文本，生成带 `data-*` 元数据的 `span`。
- `restore-manager.ts`：保存页面替换前快照或替换片段引用，实现一键恢复。
- `mutation-observer.ts`：对增量加载页面做低频补扫，避免无限重复处理。
- `replacement-service.ts`：接收内容脚本请求，做缓存命中、LLM 请求、输出清洗与兜底。

---

## 3. 核心数据流

### 3.1 首次替换流程

1. 用户开启插件并配置难度、密度、API Key。
2. `content script` 在页面完成初始渲染后启动扫描。
3. `page-detector` 找到正文根容器。
4. `text-node-scanner` 过滤出候选文本节点。
5. `paragraph-builder` 将节点聚合为多个段落块，每块控制在固定字符上限内。
6. `content script` 通过 `runtime.sendMessage` 把段落包发送给 `background`。
7. `background` 先查缓存，再决定是否调用 LLM。
8. LLM 返回 JSON 替换列表，经 `parser + sanitizer` 清洗。
9. `content script` 基于段落映射执行局部替换。
10. Tooltip 与恢复能力在替换完成后立即可用。

### 3.2 一键恢复流程

1. 用户点击 popup 内“原文模式”。
2. `background` 广播模式切换消息。
3. 当前标签页 `content script` 调用 `restore-manager`，遍历当前页面所有替换标记并恢复原文。
4. 页面不刷新，恢复结果立即可见。

### 3.3 动态页面处理

- 对知乎、掘金、公众号等懒加载页面，启用 `MutationObserver`。
- 新增节点进入正文根容器后，进入去重队列。
- 使用节流窗口（如 800ms）合并一次增量扫描。
- 已处理文本节点打上内部标记，避免重复替换。

---

## 4. LLM 协议与 Prompt 设计

### 4.1 请求体建议

```json
{
  "pageUrl": "https://example.com/article/123",
  "difficulty": "intermediate",
  "density": "medium",
  "paragraphs": [
    {
      "paragraphId": "p-001",
      "text": "插件自动识别页面正文文本，调用模型生成替换建议。"
    }
  ]
}
```

### 4.2 响应体建议

```json
{
  "paragraphs": [
    {
      "paragraphId": "p-001",
      "replacements": [
        {
          "source": "识别",
          "target": "identify",
          "level": "intermediate"
        },
        {
          "source": "建议",
          "target": "suggestion",
          "level": "intermediate"
        }
      ]
    }
  ]
}
```

### 4.3 Prompt 约束

- 仅替换适合保留原句结构的中文词语，不输出整句翻译。
- 禁止替换人名、地名、品牌名、数字、URL、邮箱、代码片段。
- 如果不适合替换，返回空数组。
- 输出必须是严格 JSON，不带 markdown 代码块。
- 单段替换数必须服从 `difficulty + density` 约束。

### 4.4 输出清洗规则

- 去重：同一段相同 `source` 和 `target` 只保留一条。
- 过滤长度异常项：`source` 为空、`target` 含空格过多、`source` 不存在于原文时直接丢弃。
- 排序：优先长词，避免短词先替换导致长词匹配失败。
- 限制最大替换数，防止模型超量输出。

---

## 5. 文本替换策略

### 5.1 替换原则

- 只处理 `TextNode`，不写 `innerHTML`。
- 同一个文本节点内按“最长匹配优先”执行替换。
- 替换后生成：

```html
<span
  class="careless-translate-token"
  data-cn="建议"
  data-en="suggestion"
  data-paragraph-id="p-001"
>
  suggestion
</span>
```

- 所有注入样式挂在插件专属前缀类名下，避免污染页面现有样式。

### 5.2 恢复策略

MVP 不建议保存整页 HTML 快照，而应保存“替换片段级元数据”：

- 对每次替换记录原始 `TextNode` 文本。
- 恢复时直接把被切分后的 `span/text` 片段合并回一个纯文本节点。
- 页面刷新后不做自动恢复，默认重新按当前模式扫描。

### 5.3 Tooltip 方案

- Tooltip 由 `content script` 注入单例容器。
- 容器建议挂到 `document.body` 下并使用 `ShadowRoot` 隔离样式。
- 鼠标悬停 token 时展示中文原词与英文替换词。
- Tooltip 第一版不做音标、发音、收藏动作。

---

## 6. 配置、缓存与存储

### 6.1 配置项

存储在 `chrome.storage.local`：

```json
{
  "enabled": true,
  "difficulty": "intermediate",
  "density": "medium",
  "apiKey": "user-input-key",
  "model": "gpt-4o-mini",
  "domainBlacklist": ["github.com", "mail.google.com"]
}
```

### 6.2 缓存策略

- 页面级缓存 Key：`hash(pageUrl + paragraphText + difficulty + density + model)`。
- 优先把段落级替换结果存入 IndexedDB。
- 设置 TTL，例如 7 天，避免旧 Prompt 污染新结果。
- 同一页面重复打开时优先命中本地缓存。

### 6.3 为什么不用纯 localStorage

- 浏览器插件更适合使用 `chrome.storage.local` 管理配置。
- 替换结果可能体量较大，适合放入 IndexedDB。
- 配置与缓存分层后，后续迁移和统计更清晰。

---

## 7. 安全、隐私与性能约束

### 7.1 隐私

- 只发送正文段落，不发送整页 HTML。
- 默认跳过密码页、支付页、邮箱页、办公系统页等高风险域名。
- popup/options 中明确提示：用户输入的是自己的 API Key，页面正文可能发送到第三方模型服务。

### 7.2 安全

- 所有 LLM 返回值在插入 DOM 前只按纯文本处理，不信任 HTML。
- Tooltip 内容使用 `textContent` 渲染，禁止 `innerHTML`。
- 消息通信做类型校验，只接收插件内部已定义消息。

### 7.3 性能

- 初次扫描限制在正文根容器，不全页盲扫。
- 分段批处理，每批字符数和段数设上限。
- 增量扫描使用节流，防止无限触发。
- 长文页优先处理首屏与邻近区域，滚动后再懒处理可见段落。

---

## 8. 测试与验收策略

### 8.1 单元测试

- `prompt.ts`：验证不同难度、密度下 Prompt 拼装正确。
- `parser.ts`：验证脏 JSON、空数据、重复词、越界词的清洗行为。
- `text-node-scanner.ts`：验证过滤规则准确。
- `replacement-engine.ts`：验证最长匹配、重复替换、恢复逻辑正确。

### 8.2 集成测试

- 在 `jsdom` 或浏览器环境模拟文章 DOM，执行完整“扫描 -> 替换 -> 恢复”链路。
- Mock `background` 返回值，验证前端替换结果与 tooltip 数据。

### 8.3 E2E 测试

- 使用 Playwright 加载本地测试页。
- 断言：
  - 开启插件后出现英文 token。
  - 悬浮后出现 tooltip。
  - 切换到原文模式后恢复中文。
  - `code/pre/input` 内文本未被替换。

### 8.4 MVP 验收标准

- 中文文章页可稳定替换，页面不明显错乱。
- 切换原文模式无需刷新。
- 错误时页面保持原文，不影响正常浏览。
- 相同页面二次打开具备明显缓存收益。

---

## 9. 分阶段实现任务

### Task 1: 项目脚手架与基础配置

**Files:**

- Create: `package.json`
- Create: `tsconfig.json`
- Create: `wxt.config.ts`
- Create: `entrypoints/background.ts`
- Create: `entrypoints/content.ts`
- Create: `entrypoints/popup/App.tsx`
- Create: `entrypoints/popup/main.tsx`
- Create: `entrypoints/options/App.tsx`
- Create: `entrypoints/options/main.tsx`
- Create: `src/domain/types.ts`
- Create: `src/config/defaults.ts`
- Create: `src/config/storage.ts`
- Test: `tests/unit/storage.test.ts`

**Step 1: Write the failing test**

```ts
import { describe, expect, it } from "vitest";
import { getDefaultSettings } from "../../src/config/defaults";

describe("getDefaultSettings", () => {
  it("returns MVP default settings", () => {
    expect(getDefaultSettings().difficulty).toBe("intermediate");
    expect(getDefaultSettings().density).toBe("medium");
    expect(getDefaultSettings().enabled).toBe(true);
  });
});
```

**Step 2: Run test to verify it fails**

Run: `pnpm vitest tests/unit/storage.test.ts`
Expected: FAIL with module or function not found.

**Step 3: Write minimal implementation**

- 初始化 `WXT + React + TypeScript`。
- 定义 MVP 设置类型、默认值、存储读写封装。

**Step 4: Run test to verify it passes**

Run: `pnpm vitest tests/unit/storage.test.ts`
Expected: PASS.

**Step 5: Commit**

```bash
git add package.json tsconfig.json wxt.config.ts entrypoints src tests
git commit -m "feat: bootstrap browser extension project"
```

### Task 2: Popup 与 Options 配置界面

**Files:**

- Modify: `entrypoints/popup/App.tsx`
- Modify: `entrypoints/options/App.tsx`
- Modify: `src/config/storage.ts`
- Create: `src/shared/message.ts`
- Test: `tests/unit/settings-form.test.tsx`

**Step 1: Write the failing test**

```tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import App from "../../entrypoints/popup/App";

describe("Popup App", () => {
  it("renders enable switch and selectors", () => {
    render(<App />);
    expect(screen.getByText("混合模式")).toBeInTheDocument();
    expect(screen.getByLabelText("难度")).toBeInTheDocument();
    expect(screen.getByLabelText("密度")).toBeInTheDocument();
  });
});
```

**Step 2: Run test to verify it fails**

Run: `pnpm vitest tests/unit/settings-form.test.tsx`
Expected: FAIL.

**Step 3: Write minimal implementation**

- Popup 提供总开关、难度、密度、当前页恢复按钮。
- Options 提供 API Key、模型、域名黑名单。
- 所有修改实时持久化到 `chrome.storage.local`。

**Step 4: Run test to verify it passes**

Run: `pnpm vitest tests/unit/settings-form.test.tsx`
Expected: PASS.

**Step 5: Commit**

```bash
git add entrypoints src tests
git commit -m "feat: add settings management UI"
```

### Task 3: Background 消息路由与 LLM 请求层

**Files:**

- Modify: `entrypoints/background.ts`
- Create: `src/background/message-router.ts`
- Create: `src/background/replacement-service.ts`
- Create: `src/background/cache-repository.ts`
- Create: `src/llm/client.ts`
- Create: `src/llm/prompt.ts`
- Create: `src/llm/parser.ts`
- Test: `tests/unit/parser.test.ts`
- Test: `tests/unit/replacement-service.test.ts`

**Step 1: Write the failing tests**

```ts
import { describe, expect, it } from "vitest";
import { sanitizeReplacements } from "../../src/llm/parser";

describe("sanitizeReplacements", () => {
  it("drops invalid replacement items", () => {
    const result = sanitizeReplacements("[]", "原始段落");
    expect(result).toEqual([]);
  });
});
```

**Step 2: Run tests to verify they fail**

Run: `pnpm vitest tests/unit/parser.test.ts tests/unit/replacement-service.test.ts`
Expected: FAIL.

**Step 3: Write minimal implementation**

- 定义插件内部消息协议。
- 拼装 Prompt，请求模型接口。
- 解析并清洗返回 JSON。
- 增加段落级缓存与超时处理。

**Step 4: Run tests to verify they pass**

Run: `pnpm vitest tests/unit/parser.test.ts tests/unit/replacement-service.test.ts`
Expected: PASS.

**Step 5: Commit**

```bash
git add entrypoints src tests
git commit -m "feat: add replacement request pipeline"
```

### Task 4: 正文识别与文本节点扫描

**Files:**

- Modify: `entrypoints/content.ts`
- Create: `src/content/page-detector.ts`
- Create: `src/content/text-node-scanner.ts`
- Create: `src/content/paragraph-builder.ts`
- Test: `tests/unit/page-detector.test.ts`
- Test: `tests/unit/text-node-scanner.test.ts`

**Step 1: Write the failing tests**

```ts
import { describe, expect, it } from "vitest";
import { getEligibleTextNodes } from "../../src/content/text-node-scanner";

describe("getEligibleTextNodes", () => {
  it("skips code and input text", () => {
    document.body.innerHTML =
      "<article><p>这里是正文</p><code>const a = 1</code></article>";
    const nodes = getEligibleTextNodes(document.body);
    expect(nodes).toHaveLength(1);
  });
});
```

**Step 2: Run tests to verify they fail**

Run: `pnpm vitest tests/unit/page-detector.test.ts tests/unit/text-node-scanner.test.ts`
Expected: FAIL.

**Step 3: Write minimal implementation**

- 正文根节点优先级识别。
- 基于 `TreeWalker` 的文本节点过滤。
- 段落聚合与 `paragraphId` 映射。

**Step 4: Run tests to verify they pass**

Run: `pnpm vitest tests/unit/page-detector.test.ts tests/unit/text-node-scanner.test.ts`
Expected: PASS.

**Step 5: Commit**

```bash
git add entrypoints src tests
git commit -m "feat: scan article text nodes safely"
```

### Task 5: 替换渲染、Tooltip 与恢复

**Files:**

- Modify: `entrypoints/content.ts`
- Create: `src/content/replacement-engine.ts`
- Create: `src/content/restore-manager.ts`
- Create: `src/content/tooltip.ts`
- Test: `tests/unit/replacement-engine.test.ts`
- Test: `tests/unit/restore-manager.test.ts`

**Step 1: Write the failing tests**

```ts
import { describe, expect, it } from "vitest";
import { applyReplacementPlan } from "../../src/content/replacement-engine";

describe("applyReplacementPlan", () => {
  it("replaces target text with metadata span", () => {
    const host = document.createElement("p");
    host.textContent = "给出技术方案";
    applyReplacementPlan(host, [
      { source: "技术方案", target: "technical solution" },
    ]);
    expect(host.querySelector('[data-cn="技术方案"]')?.textContent).toBe(
      "technical solution",
    );
  });
});
```

**Step 2: Run tests to verify they fail**

Run: `pnpm vitest tests/unit/replacement-engine.test.ts tests/unit/restore-manager.test.ts`
Expected: FAIL.

**Step 3: Write minimal implementation**

- 基于 `DocumentFragment` 执行节点级替换。
- 注入 tooltip 单例。
- 记录可恢复信息并支持一键还原。

**Step 4: Run tests to verify they pass**

Run: `pnpm vitest tests/unit/replacement-engine.test.ts tests/unit/restore-manager.test.ts`
Expected: PASS.

**Step 5: Commit**

```bash
git add entrypoints src tests
git commit -m "feat: add in-page replacement and restore flow"
```

### Task 6: 动态页面监听与去重机制

**Files:**

- Modify: `entrypoints/content.ts`
- Create: `src/content/mutation-observer.ts`
- Modify: `src/content/replacement-engine.ts`
- Test: `tests/unit/mutation-observer.test.ts`

**Step 1: Write the failing test**

```ts
import { describe, expect, it, vi } from "vitest";
import { createMutationProcessor } from "../../src/content/mutation-observer";

describe("createMutationProcessor", () => {
  it("batches multiple mutations into one scan", async () => {
    const callback = vi.fn();
    const processor = createMutationProcessor(callback);
    processor.enqueue(document.createElement("div"));
    processor.enqueue(document.createElement("div"));
    await new Promise((resolve) => setTimeout(resolve, 900));
    expect(callback).toHaveBeenCalledTimes(1);
  });
});
```

**Step 2: Run test to verify it fails**

Run: `pnpm vitest tests/unit/mutation-observer.test.ts`
Expected: FAIL.

**Step 3: Write minimal implementation**

- 监听正文根容器新增节点。
- 合并增量扫描任务。
- 对已处理节点打标，避免重复替换。

**Step 4: Run test to verify it passes**

Run: `pnpm vitest tests/unit/mutation-observer.test.ts`
Expected: PASS.

**Step 5: Commit**

```bash
git add entrypoints src tests
git commit -m "feat: support incremental page updates"
```

### Task 7: E2E 验证与发布准备

**Files:**

- Create: `tests/e2e/fixtures/article.html`
- Create: `tests/e2e/replacement.spec.ts`
- Modify: `package.json`
- Modify: `docs/2026-03-24_粗心Translate文档.md`

**Step 1: Write the failing E2E test**

```ts
import { test, expect } from "@playwright/test";

test("restores original text without reload", async ({ page }) => {
  await page.goto("/tests/e2e/fixtures/article.html");
  await expect(page.locator("[data-cn]")).toHaveCount(1);
  await page.getByRole("button", { name: "原文模式" }).click();
  await expect(page.locator("[data-cn]")).toHaveCount(0);
  await expect(page.locator("body")).toContainText("建议");
});
```

**Step 2: Run test to verify it fails**

Run: `pnpm playwright test tests/e2e/replacement.spec.ts`
Expected: FAIL.

**Step 3: Write minimal implementation**

- 建立本地测试页夹具。
- 打通插件加载、页面替换、悬浮与恢复流程。
- 补齐 README 或现有文档中的安装与调试方式。

**Step 4: Run test to verify it passes**

Run: `pnpm playwright test tests/e2e/replacement.spec.ts`
Expected: PASS.

**Step 5: Commit**

```bash
git add package.json docs tests
git commit -m "test: verify MVP replacement workflow end to end"
```

---

## 10. 风险与落地建议

### 10.1 MVP 阶段必须接受的取舍

- 暂不解决跨段落替换与复杂语义一致性问题。
- 暂不支持移动端浏览器插件生态差异。
- 暂不做词库兜底，先验证 LLM-only 路线是否成立。

### 10.2 建议优先级

1. 先保证“不破坏网页”。
2. 再保证“替换结果可恢复”。
3. 最后再优化“成本与命中率”。

### 10.3 上线前检查清单

- 敏感域名默认禁用是否生效。
- API Key 是否只存在本地扩展存储。
- 页面异常时是否优雅降级为不替换。
- popup 切换模式是否能通知当前标签页即时生效。

---

Plan complete and saved to `docs/plans/2026-03-24-careless-translate-mvp.md`.

Two execution options:

**1. Subagent-Driven (this session)** - 我在当前会话按任务逐步实现，并在每个阶段做校验。

**2. Parallel Session (separate)** - 你在新会话中使用 `executing-plans` 技能，按此计划独立推进。
