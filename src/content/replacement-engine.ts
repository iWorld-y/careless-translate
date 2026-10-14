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

const LATIN_CHAR_PATTERN: RegExp = /[A-Za-z0-9]/;
// CJK 统一表意文字、扩展 A 及兼容表意区；标点与空白不属于任何区间。
const CJK_CHAR_PATTERN: RegExp = /[\u4E00-\u9FFF\u3400-\u4DBF\uF900-\uFAFF]/;

function isTokenNode(node: Node | null): boolean {
  return node?.nodeType === Node.ELEMENT_NODE;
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
  let lastAppended: Node | null = null;

  while (cursor < originalText.length) {
    const replacement: ReplacementItem | null = findMatchingReplacement(originalText, cursor, replacements);

    if (!replacement) {
      const char: string = originalText[cursor] ?? "";

      // GB/T 15834—2011：西文单词/数字与汉字之间加一个空格。
      // token 与拉丁字母/数字、汉字之间补空格；与标点/空白不补。
      if (isTokenNode(lastAppended) && (LATIN_CHAR_PATTERN.test(char) || CJK_CHAR_PATTERN.test(char))) {
        fragmentHost.append(" ");
      }

      fragmentHost.append(char);
      lastAppended = fragmentHost.lastChild;
      cursor += 1;
      continue;
    }

    // 相邻替换 token 之间、token 紧跟拉丁字母/数字或汉字之后补空格。
    if (isTokenNode(lastAppended)) {
      fragmentHost.append(" ");
    } else {
      const previousChar: string = lastAppended?.textContent?.slice(-1) ?? "";

      if (LATIN_CHAR_PATTERN.test(previousChar) || CJK_CHAR_PATTERN.test(previousChar)) {
        fragmentHost.append(" ");
      }
    }

    fragmentHost.append(createTokenSpan(replacement, paragraphId));
    lastAppended = fragmentHost.lastChild;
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
