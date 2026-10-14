const IGNORED_TAG_NAMES: Set<string> = new Set([
  "A",
  "CODE",
  "INPUT",
  "PRE",
  "SCRIPT",
  "STYLE",
  "TEXTAREA",
]);

function isHiddenElement(element: HTMLElement): boolean {
  if (element.hidden || element.getAttribute("aria-hidden") === "true") {
    return true;
  }

  const inlineStyle: string = element.getAttribute("style") ?? "";

  return /display\s*:\s*none/i.test(inlineStyle) || /visibility\s*:\s*hidden/i.test(inlineStyle);
}

function isInsideIgnoredRegion(textNode: Text): boolean {
  let currentElement: HTMLElement | null = textNode.parentElement;

  while (currentElement) {
    if (IGNORED_TAG_NAMES.has(currentElement.tagName)) {
      return true;
    }

    if (isHiddenElement(currentElement)) {
      return true;
    }

    if (currentElement.matches('[contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"]')) {
      return true;
    }

    currentElement = currentElement.parentElement;
  }

  return false;
}

export function getEligibleTextNodes(root: Node): Text[] {
  const walker: TreeWalker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node: Node): number {
      if (!(node instanceof Text)) {
        return NodeFilter.FILTER_REJECT;
      }

      if (!node.textContent?.trim()) {
        return NodeFilter.FILTER_REJECT;
      }

      if (isInsideIgnoredRegion(node)) {
        return NodeFilter.FILTER_REJECT;
      }

      return NodeFilter.FILTER_ACCEPT;
    },
  });
  const textNodes: Text[] = [];

  while (walker.nextNode()) {
    textNodes.push(walker.currentNode as Text);
  }

  return textNodes;
}
