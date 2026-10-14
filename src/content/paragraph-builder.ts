import type { ParagraphInput } from "../domain/types";

export const PARAGRAPH_HOST_SELECTORS: string = "p, li, blockquote, h1, h2, h3, h4, h5, h6";

export interface ParagraphDescriptor extends ParagraphInput {
  container: HTMLElement;
  textNodes: Text[];
}

export function resolveParagraphContainer(textNode: Text): HTMLElement | null {
  return textNode.parentElement?.closest(PARAGRAPH_HOST_SELECTORS) ?? textNode.parentElement;
}

export function buildParagraphs(textNodes: Text[]): ParagraphDescriptor[] {
  const paragraphMap: Map<HTMLElement, Text[]> = new Map();

  for (const textNode of textNodes) {
    const container: HTMLElement | null = resolveParagraphContainer(textNode);

    if (!container) {
      continue;
    }

    const paragraphNodes: Text[] = paragraphMap.get(container) ?? [];

    paragraphNodes.push(textNode);
    paragraphMap.set(container, paragraphNodes);
  }

  return [...paragraphMap.entries()].map(([container, nodes], index: number) => ({
    paragraphId: `p-${String(index + 1).padStart(3, "0")}`,
    text: nodes.map((node: Text) => node.textContent ?? "").join(""),
    container,
    textNodes: nodes,
  }));
}
