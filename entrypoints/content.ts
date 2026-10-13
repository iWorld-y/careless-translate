import { defineContentScript } from "wxt/utils/define-content-script";

import { loadSettings } from "../src/config/storage";
import { attachLoadingSpinner } from "../src/content/loading-indicator";
import { buildParagraphs } from "../src/content/paragraph-builder";
import { observeContentMutations } from "../src/content/mutation-observer";
import { detectPageRoot } from "../src/content/page-detector";
import { applyReplacementPlan, hasManagedReplacement } from "../src/content/replacement-engine";
import { restoreAll } from "../src/content/restore-manager";
import { getEligibleTextNodes } from "../src/content/text-node-scanner";
import { ensureTooltip } from "../src/content/tooltip";
import {
  createReplacementRequestMessage,
  SET_PAGE_MODE_MESSAGE,
  TOGGLE_ORIGINAL_MODE_MESSAGE,
  type SetPageModeMessage,
  type ReplacementResponse,
} from "../src/shared/message";

function isBlacklisted(hostname: string, blacklist: string[]): boolean {
  return blacklist.some((domain: string) => hostname === domain || hostname.endsWith(`.${domain}`));
}

/** 同页防重入：上一次替换还没回来时忽略新的触发。 */
let isScanInFlight: boolean = false;

async function scanAndReplace(root: ParentNode, pageUrl: string): Promise<void> {
  if (isScanInFlight) {
    return;
  }

  const settings = await loadSettings();

  if (!settings.enabled || isBlacklisted(window.location.hostname, settings.domainBlacklist)) {
    return;
  }

  const textNodes: Text[] = getEligibleTextNodes(root);
  const paragraphs = buildParagraphs(textNodes).filter(
    (paragraph) => !hasManagedReplacement(paragraph.container),
  );

  if (paragraphs.length === 0) {
    return;
  }

  isScanInFlight = true;
  const removeSpinners: Array<() => void> = paragraphs.map((paragraph) =>
    attachLoadingSpinner(paragraph.container),
  );

  try {
    const response = (await chrome.runtime.sendMessage(
      createReplacementRequestMessage({
        pageUrl,
        difficulty: settings.difficulty,
        density: settings.density,
        model: settings.model,
        paragraphs: paragraphs.map((paragraph) => ({
          paragraphId: paragraph.paragraphId,
          text: paragraph.text,
        })),
      }),
    )) as ReplacementResponse;

    if (response?.error) {
      console.warn("[Careless Translate] 替换请求失败：", response.error);
      return;
    }

    for (const paragraph of paragraphs) {
      const paragraphResult = response.paragraphs.find((item) => item.paragraphId === paragraph.paragraphId);

      if (!paragraphResult || paragraphResult.replacements.length === 0) {
        continue;
      }

      applyReplacementPlan(paragraph.container, paragraphResult.replacements, paragraph.paragraphId);
    }
  } finally {
    isScanInFlight = false;
    for (const removeSpinner of removeSpinners) {
      removeSpinner();
    }
  }
}

export default defineContentScript({
  matches: ["<all_urls>"],
  main() {
    const tooltip = ensureTooltip();

    tooltip.mount();

    const pageRoot: HTMLElement | null = detectPageRoot(document.body);

    if (!pageRoot) {
      return;
    }

    chrome.runtime.onMessage.addListener((message: unknown) => {
      if (
        typeof message === "object" &&
        message !== null &&
        "type" in message &&
        message.type === TOGGLE_ORIGINAL_MODE_MESSAGE
      ) {
        restoreAll(pageRoot);
      }

      if (
        typeof message === "object" &&
        message !== null &&
        "type" in message &&
        message.type === SET_PAGE_MODE_MESSAGE
      ) {
        const pageModeMessage: SetPageModeMessage = message as SetPageModeMessage;

        if (pageModeMessage.mode === "original") {
          restoreAll(pageRoot);
        }

        if (pageModeMessage.mode === "mixed") {
          void scanAndReplace(pageRoot, window.location.href);
        }
      }

      return false;
    });

    // 默认不替换；按下 Option/Alt + A 才开始混合替换，再按还原为原文。
    window.addEventListener(
      "keydown",
      (event: KeyboardEvent) => {
        if (event.altKey && !event.ctrlKey && !event.metaKey && (event.code === "KeyA" || event.key === "a")) {
          event.preventDefault();

          if (hasManagedReplacement(pageRoot)) {
            restoreAll(pageRoot);
            return;
          }

          void scanAndReplace(pageRoot, window.location.href);
        }
      },
      { capture: true },
    );

    observeContentMutations(pageRoot, (nodes: HTMLElement[]) => {
      // 动态插入的内容保持自动替换（它们出现在用户已选择混合模式的页面上）。
      for (const node of nodes) {
        if (hasManagedReplacement(node) || !hasManagedReplacement(pageRoot)) {
          continue;
        }

        void scanAndReplace(node, window.location.href);
      }
    });

    console.info("Careless Translate content script ready");
  },
});
