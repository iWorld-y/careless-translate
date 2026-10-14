import { FRAGMENT_ATTRIBUTE, ORIGINAL_TEXT_ATTRIBUTE } from "./replacement-engine";

export function restoreAll(root: ParentNode = document.body): number {
  const fragments: HTMLElement[] = [...root.querySelectorAll<HTMLElement>(`[${FRAGMENT_ATTRIBUTE}]`)];

  for (const fragment of fragments) {
    const originalText: string = fragment.getAttribute(ORIGINAL_TEXT_ATTRIBUTE) ?? "";

    fragment.replaceWith(document.createTextNode(originalText));
  }

  return fragments.length;
}
