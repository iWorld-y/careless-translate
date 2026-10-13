import { defineContentScript } from "wxt/utils/define-content-script";

import { loadSettings } from "../src/config/storage";
import { observeContentMutations } from "../src/content/mutation-observer";
import { detectPageRoot } from "../src/content/page-detector";
import { createReplacementController } from "../src/content/replacement-controller";
import { hasManagedReplacement } from "../src/content/replacement-engine";
import { restoreAll } from "../src/content/restore-manager";
import { collectSelectionTextNodes, getActiveRange } from "../src/content/selection-collector";
import { createSelectionTrigger } from "../src/content/selection-trigger";
import { ensureTooltip } from "../src/content/tooltip";
import {
  SET_PAGE_MODE_MESSAGE,
  TOGGLE_ORIGINAL_MODE_MESSAGE,
  type SetPageModeMessage,
} from "../src/shared/message";

function isBlacklisted(hostname: string, blacklist: string[]): boolean {
  return blacklist.some((domain: string) => hostname === domain || hostname.endsWith(`.${domain}`));
}

async function main(): Promise<void> {
  const tooltip = ensureTooltip();

  tooltip.mount();

  const detectedRoot: HTMLElement | null = detectPageRoot(document.body);

  if (!detectedRoot) {
    return;
  }

  const pageRoot: HTMLElement = detectedRoot;
  const settings = await loadSettings();
  const controller = createReplacementController();
  const triggerSelectionReplacement = createSelectionTrigger({
    controller,
    pageRoot,
  });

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
        void controller.scanAndReplace(pageRoot, window.location.href);
      }
    }

    return false;
  });

  // 框选后按 Option/Alt + A 对选区段落换词，再按在还原/换词间切换；无框选且无记忆时不生效。
  window.addEventListener(
    "keydown",
    (event: KeyboardEvent) => {
      if (event.altKey && !event.ctrlKey && !event.metaKey && (event.code === "KeyA" || event.key === "a")) {
        event.preventDefault();

        if (!settings.enabled || isBlacklisted(window.location.hostname, settings.domainBlacklist)) {
          return;
        }

        void triggerSelectionReplacement();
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

      void controller.scanAndReplace(node, window.location.href);
    }
  });

  console.info("Careless Translate content script ready");
}

export default defineContentScript({
  matches: ["<all_urls>"],
  main() {
    void main();
  },
});
