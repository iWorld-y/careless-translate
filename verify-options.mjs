// 重新实测：连接测试应在 10s 超时后落到 unreachable 终态
import { chromium } from "./node_modules/.pnpm/playwright-core@1.58.2/node_modules/playwright-core/index.mjs";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const userDataDir = mkdtempSync(join(tmpdir(), "ct-net3-"));
const extensionPath = "/Users/jty/project/粗心Translate/.output/chrome-mv3";
const executablePath = "/Users/jty/Library/Caches/ms-playwright/chromium-1234/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing";

const context = await chromium.launchPersistentContext(userDataDir, {
  headless: false,
  executablePath,
  args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`, "--no-first-run"],
});

let extensionId = null;
for (let i = 0; i < 24 && !extensionId; i++) {
  for (const worker of context.serviceWorkers()) {
    if (worker.url().includes("chrome-extension")) extensionId = new URL(worker.url()).host;
  }
  if (!extensionId) await new Promise((r) => setTimeout(r, 500));
}

const page = await context.newPage();
await page.goto(`chrome-extension://${extensionId}/options.html`);
await page.waitForSelector("text=模型服务", { timeout: 10000 });

await page.getByRole("button", { name: "测试连接" }).click();
await page.waitForFunction(
  () => document.querySelector(".options-test__text")?.getAttribute("data-state") !== "testing",
  { timeout: 15000 },
);

const finalState = await page.locator(".options-test__text").getAttribute("data-state");
const finalText = (await page.locator(".options-test__text").textContent())?.trim();
const btnEnabled = await page.getByRole("button", { name: "测试连接" }).isDisabled();
console.log(JSON.stringify({ finalState, finalText, btnEnabled }));

await context.close();
rmSync(userDataDir, { recursive: true, force: true });
