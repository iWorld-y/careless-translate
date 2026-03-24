const PRIORITY_SELECTORS: string[] = ["article", "main", '[role="main"]'];
const BLOCK_TAGS: Set<string> = new Set([
  "ARTICLE",
  "DIV",
  "MAIN",
  "SECTION",
  "P",
  "LI",
  "BLOCKQUOTE",
]);

function getTextLength(element: HTMLElement): number {
  return element.textContent?.replace(/\s+/g, "").length ?? 0;
}

function scoreElement(element: HTMLElement): number {
  const textLength: number = getTextLength(element);
  const paragraphCount: number = element.querySelectorAll("p").length;
  const childBlockCount: number = [...element.children].filter((child) => {
    return child instanceof HTMLElement && BLOCK_TAGS.has(child.tagName);
  }).length;

  return textLength + paragraphCount * 40 - childBlockCount * 30;
}

export function detectPageRoot(root: ParentNode = document.body): HTMLElement | null {
  for (const selector of PRIORITY_SELECTORS) {
    const matchedElement: HTMLElement | null = root.querySelector(selector);

    if (matchedElement) {
      return matchedElement;
    }
  }

  const candidates: HTMLElement[] = [...root.querySelectorAll<HTMLElement>("*")].filter(
    (element: HTMLElement) => BLOCK_TAGS.has(element.tagName) && getTextLength(element) > 0,
  );

  const bestCandidate: HTMLElement | undefined = candidates.sort((left, right) => {
    return scoreElement(right) - scoreElement(left);
  })[0];

  return bestCandidate ?? (root instanceof HTMLElement ? root : null);
}
