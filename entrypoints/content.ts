import { defineContentScript } from "wxt/utils/define-content-script";

import { loadSettings } from "../src/config/storage";
import { buildParagraphs } from "../src/content/paragraph-builder";
import { observeContentMutations } from "../src/content/mutation-observer";
import { detectPageRoot } from "../src/content/page-detector";
import { applyReplacementPlan, hasManagedReplacement } from "../src/content/replacement-engine";
import { restoreAll } from "../src/content/restore-manager";
import { getEligibleTextNodes } from "../src/content/text-node-scanner";
import { ensureTooltip } from "../src/content/tooltip";
import type { ExtensionSettings } from "../src/domain/types";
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

async function scanAndReplace(root: ParentNode, pageUrl: string): Promise<void> {
  const settings = await loadSettings();

  if (!settings.enabled || isBlacklisted(window.location.hostname, settings.domainBlacklist)) {
    return;
  }

  const textNodes: Text[] = getEligibleTextNodes(root);
  const paragraphs = buildParagraphs(textNodes);

  if (paragraphs.length === 0) {
    return;
  }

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

  for (const paragraph of paragraphs) {
    const paragraphResult = response.paragraphs.find((item) => item.paragraphId === paragraph.paragraphId);

    if (!paragraphResult || paragraphResult.replacements.length === 0) {
      continue;
    }

    applyReplacementPlan(paragraph.container, paragraphResult.replacements, paragraph.paragraphId);
  }
}

async function applyStoredMode(pageRoot: HTMLElement): Promise<void> {
  const settings: ExtensionSettings = await loadSettings();

  if (settings.enabled) {
    await scanAndReplace(pageRoot, window.location.href);
    return;
  }

  restoreAll(pageRoot);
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

    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== "local" || !changes.settings) {
        return;
      }

      void applyStoredMode(pageRoot);
    });

    void scanAndReplace(pageRoot, window.location.href);

    observeContentMutations(pageRoot, (nodes: HTMLElement[]) => {
      for (const node of nodes) {
        void scanAndReplace(node, window.location.href);
      }
    });

    console.info("Careless Translate content script ready");
  },
});
