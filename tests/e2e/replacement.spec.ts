import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { createServer, type Server } from "node:http";

import { chromium, expect, test, type BrowserContext, type Page } from "@playwright/test";

import type { ParagraphInput, ReplacementItem } from "../../src/domain/types";

const CURRENT_DIR: string = dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT: string = resolve(CURRENT_DIR, "../..");
const EXTENSION_PATH: string = join(PROJECT_ROOT, ".output/chrome-mv3");
const ARTICLE_PATH: string = join(CURRENT_DIR, "fixtures/manual-playground.html");
const API_ENDPOINT: string = "https://api.longcat.chat/openai/v1/chat/completions";

const PNPM_CLI: readonly string[] = (process.env.PNPM_CLI ?? "pnpm").split(" ").filter(Boolean);

async function createFixtureServer(): Promise<{ server: Server; url: string }> {
  const html: string = await readFile(ARTICLE_PATH, "utf8");

  return await new Promise((resolveServer) => {
    const server: Server = createServer((_request, response) => {
      response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      response.end(html);
    });

    server.listen(0, "127.0.0.1", () => {
      const address = server.address();

      if (!address || typeof address === "string") {
        throw new Error("Failed to bind fixture server");
      }

      resolveServer({
        server,
        url: `http://127.0.0.1:${address.port}/manual-playground.html`,
      });
    });
  });
}

async function waitForExtensionId(context: BrowserContext): Promise<string> {
  let serviceWorker = context.serviceWorkers()[0];

  if (!serviceWorker) {
    serviceWorker = await context.waitForEvent("serviceworker");
  }

  return serviceWorker.url().split("/")[2] ?? "";
}

async function configureExtension(page: Page, extensionId: string): Promise<void> {
  await page.goto(`chrome-extension://${extensionId}/options.html`);
  await page.getByLabel("API Key").fill("test-api-key");
  await page.getByLabel("LLM Endpoint").fill(API_ENDPOINT);
  await page.getByRole("textbox", { name: "模型" }).fill("gpt-4o-mini");
  await page.getByRole("button", { name: "保存设置" }).click();
  await expect(page.getByRole("status")).toContainText("设置已保存");
}

/** 框选指定段落的部分文字，验证按整个段落处理。 */
async function selectParagraph(page: Page, index: number = 0): Promise<void> {
  await page.evaluate((paragraphIndex: number) => {
    const paragraph: HTMLParagraphElement | null =
      document.querySelectorAll<HTMLParagraphElement>("article p")[paragraphIndex] ?? null;
    const textNode: Node | null = paragraph?.firstChild ?? null;

    if (!paragraph || !textNode) {
      throw new Error("fixture paragraph not found");
    }

    const range: Range = document.createRange();

    range.setStart(textNode, 0);
    range.setEnd(textNode, 3);
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(range);
  }, index);
}

async function clearSelection(page: Page): Promise<void> {
  await page.evaluate(() => {
    window.getSelection()?.removeAllRanges();
  });
}

async function pressAltA(page: Page): Promise<void> {
  await page.keyboard.press("Alt+a");
}

test("replaces only the selected region and alternates with Alt+A", async () => {
  execFileSync(PNPM_CLI[0]!, PNPM_CLI.slice(1).concat(["build"]), { cwd: PROJECT_ROOT, stdio: "inherit" });

  const { server, url } = await createFixtureServer();
  const userDataDir: string = await mkdtemp(join(tmpdir(), "careless-translate-e2e-"));

  let context: BrowserContext | null = null;
  let releaseSlowConfirmation: () => void = () => {};

  try {
    context = await chromium.launchPersistentContext(userDataDir, {
      channel: "chromium",
      executablePath: process.env.CHROMIUM_PATH,
      args: [
        `--disable-extensions-except=${EXTENSION_PATH}`,
        `--load-extension=${EXTENSION_PATH}`,
      ],
    });

    const modelRequests: Array<Record<string, unknown>> = [];
    const replacements: ReplacementItem[] = [
      { source: "建议", target: "suggestion" },
      { source: "收集", target: "collect" },
      { source: "查阅", target: "consult" },
      { source: "记录", target: "record" },
      { source: "性能", target: "performance" },
      { source: "耐心", target: "patience" },
    ];
    let notifySlowConfirmation!: () => void;
    const slowConfirmationStarted: Promise<void> = new Promise((resolve) => {
      notifySlowConfirmation = resolve;
    });
    const slowConfirmationReleased: Promise<void> = new Promise((resolve) => {
      releaseSlowConfirmation = resolve;
    });

    await context.route(API_ENDPOINT, async (route) => {
      const requestBody: string = route.request().postData() ?? "{}";

      modelRequests.push(JSON.parse(requestBody) as Record<string, unknown>);

      const prompt: string = (JSON.parse(requestBody) as { messages?: Array<{ content?: string }> }).messages?.[0]?.content ?? "";

      let responseContent: string;
      if (prompt.includes("vocabulary planner")) {
        const paragraphs = JSON.parse(prompt.split("Paragraphs: ")[1]!) as ParagraphInput[];
        responseContent = JSON.stringify({
          plan: paragraphs.flatMap((paragraph: ParagraphInput) => {
            const replacement: ReplacementItem | undefined = replacements.find((item: ReplacementItem) =>
              paragraph.text.includes(item.source),
            );
            return replacement ? [{ paragraphId: paragraph.paragraphId, ...replacement }] : [];
          }),
        });
      } else {
        const paragraph = JSON.parse(prompt.match(/^Paragraph: (.+)$/m)![1]!) as ParagraphInput;
        const candidates = JSON.parse(prompt.match(/^Candidates: (.+)$/m)![1]!) as ReplacementItem[];
        if (paragraph.text.includes("耐心")) {
          notifySlowConfirmation();
          await slowConfirmationReleased;
        }
        responseContent = JSON.stringify({ replacements: candidates });
      }

      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({
          choices: [
            {
              message: {
                content: responseContent,
              },
            },
          ],
        }),
      });
    });

    const extensionId: string = await waitForExtensionId(context);
    const optionsPage: Page = await context.newPage();

    await configureExtension(optionsPage, extensionId);

    const articlePage: Page = await context.newPage();

    await articlePage.goto(url);
    const originalFirst: string | null = await articlePage.locator("article p").nth(0).textContent();
    const originalSecond: string | null = await articlePage.locator("article p").nth(1).textContent();

    // 新交互：页面加载不自动替换；无框选按 Alt+A 也不生效。
    await expect(articlePage.locator("[data-cn]")).toHaveCount(0);
    await pressAltA(articlePage);
    await expect(articlePage.locator("[data-cn]")).toHaveCount(0);

    // 框选第一个段落的一部分 + Alt+A：整段替换，pre 区域不受影响。
    await selectParagraph(articlePage);
    await pressAltA(articlePage);

    await expect(articlePage.locator("article p [data-cn]")).toHaveCount(1);
    await expect(articlePage.locator("article p [data-cn]")).toContainText("suggestion");
    await expect(articlePage.locator("pre [data-cn]")).toHaveCount(0);
    await expect(articlePage.locator("h1 [data-cn]")).toHaveCount(0);

    // 第二次即使框选新段落，也只还原，不触发新段落换词。
    const requestCountAfterFirst: number = modelRequests.length;
    await selectParagraph(articlePage, 1);
    await pressAltA(articlePage);

    await expect(articlePage.locator("[data-cn]")).toHaveCount(0);
    expect(await articlePage.locator("article p").nth(0).textContent()).toBe(originalFirst);
    expect(await articlePage.locator("article p").nth(1).textContent()).toBe(originalSecond);
    expect(modelRequests).toHaveLength(requestCountAfterFirst);

    // 第三次处理新框选，同时从缓存重显先前段落；第四次统一还原。
    await selectParagraph(articlePage, 1);
    await pressAltA(articlePage);
    await expect(articlePage.locator("article p [data-cn]")).toHaveCount(2);
    await expect(articlePage.locator("article p").nth(1)).toContainText("collect");
    await clearSelection(articlePage);
    await pressAltA(articlePage);
    await expect(articlePage.locator("[data-cn]")).toHaveCount(0);

    // 第五次重显不增加模型请求，第六次逐字符恢复原文。
    const requestCountBeforeReshow: number = modelRequests.length;
    await pressAltA(articlePage);

    await expect(articlePage.locator("article p [data-cn]")).toHaveCount(2);
    expect(modelRequests.length).toBe(requestCountBeforeReshow);
    await pressAltA(articlePage);
    await expect(articlePage.locator("[data-cn]")).toHaveCount(0);
    expect(await articlePage.locator("article p").nth(0).textContent()).toBe(originalFirst);
    expect(await articlePage.locator("article p").nth(1).textContent()).toBe(originalSecond);

    // 第七次混合显示后追加动态段落，第八次一并还原，观察回调不能重新换词。
    await pressAltA(articlePage);
    await expect(articlePage.locator("[data-cn]")).toHaveCount(2);
    await articlePage.getByRole("button", { name: "添加一段新文字" }).click();
    await expect(articlePage.locator("#dynamic-list [data-cn]")).toHaveCount(1);
    const requestCountAfterDynamic: number = modelRequests.length;
    await pressAltA(articlePage);
    await expect(articlePage.locator("[data-cn]")).toHaveCount(0);
    await articlePage.waitForTimeout(1100);
    await expect(articlePage.locator("[data-cn]")).toHaveCount(0);
    expect(modelRequests).toHaveLength(requestCountAfterDynamic);
    await pressAltA(articlePage);
    await expect(articlePage.locator("[data-cn]")).toHaveCount(3);
    expect(modelRequests).toHaveLength(requestCountAfterDynamic);
    await pressAltA(articlePage);
    await expect(articlePage.locator("[data-cn]")).toHaveCount(0);

    // 原文模式追加内容不请求模型；慢请求期间的第十二次按键立即还原。
    await articlePage.evaluate(() => {
      const paragraph: HTMLParagraphElement = document.createElement("p");
      paragraph.id = "slow-paragraph";
      paragraph.textContent = "新的段落需要耐心，等待结果时也可以立即显示原文。";
      document.querySelector("article")!.append(paragraph);
    });
    await articlePage.waitForTimeout(1100);
    expect(modelRequests).toHaveLength(requestCountAfterDynamic);
    const slowIndex: number = await articlePage.locator("article p").count() - 1;
    await selectParagraph(articlePage, slowIndex);
    await pressAltA(articlePage);
    await slowConfirmationStarted;
    await clearSelection(articlePage);
    await pressAltA(articlePage);
    await expect(articlePage.locator("[data-cn]")).toHaveCount(0);
    await expect(articlePage.locator(".careless-translate-spinner")).toHaveCount(0);

    // 第十三次等待旧请求填充缓存，再重显；第十四次仍能完整还原。
    const requestCountBeforeRelease: number = modelRequests.length;
    await pressAltA(articlePage);
    releaseSlowConfirmation();
    await expect(articlePage.locator("#slow-paragraph [data-cn]")).toHaveText("patience");
    await expect(articlePage.locator("[data-cn]")).toHaveCount(4);
    expect(modelRequests).toHaveLength(requestCountBeforeRelease);
    await pressAltA(articlePage);
    await expect(articlePage.locator("[data-cn]")).toHaveCount(0);
    await expect(articlePage.locator("#slow-paragraph")).toHaveText("新的段落需要耐心，等待结果时也可以立即显示原文。");

    // 请求载荷不含 difficulty/density 字段（ Breaking 契约变更的守护断言）。
    for (const requestBody of modelRequests) {
      expect(requestBody).not.toHaveProperty("difficulty");
      expect(requestBody).not.toHaveProperty("density");
    }
  } finally {
    releaseSlowConfirmation();
    server.close();

    if (context) {
      await context.close();
    }

    await rm(userDataDir, { force: true, recursive: true });
  }
});
