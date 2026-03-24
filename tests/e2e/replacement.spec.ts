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
  await page.getByLabel("模型").fill("gpt-4o-mini");
  await page.getByRole("button", { name: "保存设置" }).click();
  await expect(page.getByRole("status")).toContainText("设置已保存");
}

test("restores original text without reload", async () => {
  execFileSync("pnpm", ["build"], { cwd: PROJECT_ROOT, stdio: "inherit" });

  const { server, url } = await createFixtureServer();
  const userDataDir: string = await mkdtemp(join(tmpdir(), "careless-translate-e2e-"));

  let context: BrowserContext | null = null;

  try {
    context = await chromium.launchPersistentContext(userDataDir, {
      channel: "chromium",
      args: [
        `--disable-extensions-except=${EXTENSION_PATH}`,
        `--load-extension=${EXTENSION_PATH}`,
      ],
    });

    await context.route(API_ENDPOINT, async (route) => {
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  paragraphs: [
                    {
                      paragraphId: "p-002",
                      replacements: [
                        {
                          source: "建议",
                          target: "suggestion",
                          level: "intermediate",
                        },
                      ],
                    },
                  ],
                }),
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
    await expect(articlePage.locator("[data-cn]")).toHaveCount(1);
    await expect(articlePage.locator("pre [data-cn]")).toHaveCount(0);

    await articlePage.locator("[data-cn]").hover();
    await expect(articlePage.locator("#careless-translate-tooltip-host")).toContainText("建议 -> suggestion");

    const popupPage: Page = await context.newPage();

    await popupPage.goto(`chrome-extension://${extensionId}/popup.html`);
    await popupPage.getByRole("button", { name: "原文模式" }).click();

    await expect(articlePage.locator("[data-cn]")).toHaveCount(0);
    await expect(articlePage.locator("body")).toContainText("建议");
  } finally {
    server.close();

    if (context) {
      await context.close();
    }

    await rm(userDataDir, { force: true, recursive: true });
  }
});
