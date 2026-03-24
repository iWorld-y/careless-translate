import type { ReplacementItem } from "../domain/types";

import { getEligibleTextNodes } from "./text-node-scanner";

export const TOKEN_CLASS_NAME: string = "careless-translate-token";
export const FRAGMENT_ATTRIBUTE: string = "data-careless-fragment";
export const ORIGINAL_TEXT_ATTRIBUTE: string = "data-careless-original-text";
export const PROCESSED_ATTRIBUTE: string = "data-careless-processed";

export function hasManagedReplacement(root: ParentNode): boolean {
  if (root instanceof Element && root.matches(`[${FRAGMENT_ATTRIBUTE}]`)) {
    return true;
  }

  return Boolean(root.querySelector?.(`[${FRAGMENT_ATTRIBUTE}]`));
}

function sortReplacements(replacements: ReplacementItem[]): ReplacementItem[] {
  return [...replacements].sort((left: ReplacementItem, right: ReplacementItem) => {
    return right.source.length - left.source.length;
  });
}

function findMatchingReplacement(
  text: string,
  index: number,
  replacements: ReplacementItem[],
): ReplacementItem | null {
  for (const replacement of replacements) {
    if (text.startsWith(replacement.source, index)) {
      return replacement;
    }
  }

  return null;
}

function createTokenSpan(replacement: ReplacementItem, paragraphId: string): HTMLSpanElement {
  const token: HTMLSpanElement = document.createElement("span");

  token.className = TOKEN_CLASS_NAME;
  token.dataset.cn = replacement.source;
  token.dataset.en = replacement.target;
  token.dataset.paragraphId = paragraphId;
  token.dataset.carelessProcessed = "true";
  token.textContent = replacement.target;

  return token;
}

function createReplacementFragment(
  originalText: string,
  replacements: ReplacementItem[],
  paragraphId: string,
): HTMLSpanElement | null {
  const fragmentHost: HTMLSpanElement = document.createElement("span");

  fragmentHost.setAttribute(FRAGMENT_ATTRIBUTE, "true");
  fragmentHost.setAttribute(ORIGINAL_TEXT_ATTRIBUTE, originalText);
  fragmentHost.setAttribute(PROCESSED_ATTRIBUTE, "true");

  let cursor: number = 0;
  let matched: boolean = false;

  while (cursor < originalText.length) {
    const replacement: ReplacementItem | null = findMatchingReplacement(originalText, cursor, replacements);

    if (!replacement) {
      fragmentHost.append(originalText[cursor] ?? "");
      cursor += 1;
      continue;
    }

    fragmentHost.append(createTokenSpan(replacement, paragraphId));
    cursor += replacement.source.length;
    matched = true;
  }

  return matched ? fragmentHost : null;
}

export function applyReplacementPlan(
  host: ParentNode,
  replacements: ReplacementItem[],
  paragraphId: string = "",
): number {
  const orderedReplacements: ReplacementItem[] = sortReplacements(replacements);

  if (orderedReplacements.length === 0) {
    return 0;
  }

  let replacedCount: number = 0;

  for (const textNode of getEligibleTextNodes(host)) {
    if (textNode.parentElement?.closest(`[${FRAGMENT_ATTRIBUTE}]`)) {
      continue;
    }

    const originalText: string = textNode.textContent ?? "";
    const fragmentHost: HTMLSpanElement | null = createReplacementFragment(
      originalText,
      orderedReplacements,
      paragraphId,
    );

    if (!fragmentHost) {
      continue;
    }

    textNode.replaceWith(fragmentHost);
    replacedCount += 1;
  }

  return replacedCount;
}
