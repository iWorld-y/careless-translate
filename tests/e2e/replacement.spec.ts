import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { createServer, type Server } from "node:http";

import { chromium, expect, test, type BrowserContext, type Page } from "@playwright/test";

const CURRENT_DIR: string = dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT: string = resolve(CURRENT_DIR, "../..");
const EXTENSION_PATH: string = join(PROJECT_ROOT, ".output/chrome-mv3");
const ARTICLE_PATH: string = join(CURRENT_DIR, "fixtures/article.html");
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
        url: `http://127.0.0.1:${address.port}/tests/e2e/fixtures/article.html`,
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

/** 在页面上框选第一个 <p> 的部分文字（选区只覆盖段落一部分，验证整段处理）。 */
async function selectFirstParagraph(page: Page): Promise<void> {
  await page.evaluate(() => {
    const paragraph: HTMLParagraphElement | null = document.querySelector("article p");
    const textNode: Node | null = paragraph?.firstChild ?? null;

    if (!paragraph || !textNode) {
      throw new Error("fixture paragraph not found");
    }

    const range: Range = document.createRange();

    range.setStart(textNode, 0);
    range.setEnd(textNode, 3);
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(range);
  });
}

async function clearSelection(page: Page): Promise<void> {
  await page.evaluate(() => {
    window.getSelection()?.removeAllRanges();
  });
}

async function pressAltA(page: Page): Promise<void> {
  await page.keyboard.press("Alt+a");
}

test("replaces only the selected region and toggles with Alt+A", async () => {
  execFileSync(PNPM_CLI[0]!, PNPM_CLI.slice(1).concat(["build"]), { cwd: PROJECT_ROOT, stdio: "inherit" });

  const { server, url } = await createFixtureServer();
  const userDataDir: string = await mkdtemp(join(tmpdir(), "careless-translate-e2e-"));

  let context: BrowserContext | null = null;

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

    await context.route(API_ENDPOINT, async (route) => {
      const requestBody: string = route.request().postData() ?? "{}";

      modelRequests.push(JSON.parse(requestBody) as Record<string, unknown>);

      const prompt: string = (JSON.parse(requestBody) as { messages?: Array<{ content?: string }> }).messages?.[0]?.content ?? "";

      // 两阶段：规划请求返回映射表，确认请求返回该段最终替换列表。
      const responseContent: string = prompt.includes("vocabulary planner")
        ? JSON.stringify({
            plan: [{ paragraphId: "p-001", source: "建议", target: "suggestion" }],
          })
        : JSON.stringify({
            replacements: [{ source: "建议", target: "suggestion" }],
          });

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

    // 新交互：页面加载不自动替换；无框选按 Alt+A 也不生效。
    await expect(articlePage.locator("[data-cn]")).toHaveCount(0);
    await pressAltA(articlePage);
    await expect(articlePage.locator("[data-cn]")).toHaveCount(0);

    // 框选第一个段落的一部分 + Alt+A：整段替换，pre 区域不受影响。
    await selectFirstParagraph(articlePage);
    await pressAltA(articlePage);

    await expect(articlePage.locator("article p [data-cn]")).toHaveCount(1);
    await expect(articlePage.locator("article p [data-cn]")).toContainText("suggestion");
    await expect(articlePage.locator("pre [data-cn]")).toHaveCount(0);
    await expect(articlePage.locator("h1 [data-cn]")).toHaveCount(0);

    // 无新框选再按 Alt+A：累积段落全部还原。
    await clearSelection(articlePage);
    await pressAltA(articlePage);

    await expect(articlePage.locator("[data-cn]")).toHaveCount(0);
    await expect(articlePage.locator("article p")).toContainText("建议");

    // 再按：全部重显，走后台缓存（重显阶段模型请求计数不增长）。
    const requestCountBeforeReshow: number = modelRequests.length;
    await pressAltA(articlePage);

    await expect(articlePage.locator("article p [data-cn]")).toHaveCount(1);
    await expect(articlePage.locator("article p [data-cn]")).toContainText("suggestion");
    expect(modelRequests.length).toBe(requestCountBeforeReshow);

    // 再按：还原，回到原文（复原/重显继续翻转）。
    await clearSelection(articlePage);
    await pressAltA(articlePage);

    await expect(articlePage.locator("[data-cn]")).toHaveCount(0);
    await expect(articlePage.locator("article p")).toContainText("建议");

    // 请求载荷不含 difficulty/density 字段（ Breaking 契约变更的守护断言）。
    for (const requestBody of modelRequests) {
      expect(requestBody).not.toHaveProperty("difficulty");
      expect(requestBody).not.toHaveProperty("density");
    }
  } finally {
    server.close();

    if (context) {
      await context.close();
    }

    await rm(userDataDir, { force: true, recursive: true });
  }
});
