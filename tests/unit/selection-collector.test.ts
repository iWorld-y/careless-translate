// @vitest-environment jsdom

import { beforeEach, describe, expect, it } from "vitest";

import { collectSelectionTextNodes, getActiveRange } from "../../src/content/selection-collector";

function selectRange(start: Node, startOffset: number, end: Node, endOffset: number): Range {
  const range: Range = document.createRange();

  range.setStart(start, startOffset);
  range.setEnd(end, endOffset);
  window.getSelection()?.removeAllRanges();
  window.getSelection()?.addRange(range);

  return range;
}

function firstText(parent: ParentNode): Text {
  const node: Node | null = parent.firstChild;

  if (!(node instanceof Text)) {
    throw new Error("expected a text node");
  }

  return node;
}

describe("getActiveRange", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    window.getSelection()?.removeAllRanges();
  });

  it("returns null when nothing is selected", () => {
    expect(getActiveRange()).toBeNull();
  });

  it("returns null for collapsed selection", () => {
    document.body.innerHTML = "<p>正文</p>";
    selectRange(firstText(document.querySelector("p")!), 2, firstText(document.querySelector("p")!), 2);

    expect(getActiveRange()).toBeNull();
  });

  it("returns the range for a non-collapsed selection", () => {
    document.body.innerHTML = "<p>正文</p>";
    const text: Text = firstText(document.querySelector("p")!);
    const range: Range = selectRange(text, 0, text, 2);

    expect(getActiveRange()).toBe(range);
  });
});

describe("collectSelectionTextNodes", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    window.getSelection()?.removeAllRanges();
  });

  it("returns empty for selection fully inside ignored region", () => {
    document.body.innerHTML = "<article><p>正文</p><code>const a = 1</code></article>";
    const code: Text = firstText(document.querySelector("code")!);
    const range: Range = selectRange(code, 0, code, 6);

    expect(collectSelectionTextNodes(document.body, range)).toHaveLength(0);
  });

  it("collects whole paragraph nodes when selection covers part of it", () => {
    document.body.innerHTML = "<article><p>第一段完整内容</p><p>第二段完整内容</p></article>";
    const first: Text = firstText(document.querySelectorAll("p")[0]!);
    const range: Range = selectRange(first, 0, first, 2);

    const nodes: Text[] = collectSelectionTextNodes(document.body, range);

    expect(nodes).toHaveLength(1);
    expect(nodes[0]!.parentElement).toBe(document.querySelectorAll("p")[0]);
    expect(nodes[0]!.textContent).toBe("第一段完整内容");
  });

  it("collects nodes across paragraphs intersected by the selection", () => {
    document.body.innerHTML = "<article><p>第一段</p><p>第二段</p><p>第三段</p></article>";
    const first: Text = firstText(document.querySelectorAll("p")[0]!);
    const second: Text = firstText(document.querySelectorAll("p")[1]!);
    const range: Range = selectRange(first, 1, second, 2);

    const nodes: Text[] = collectSelectionTextNodes(document.body, range);
    const containers: Array<Node | null> = nodes.map((node: Text) => node.parentElement);

    expect(containers).toContain(document.querySelectorAll("p")[0]);
    expect(containers).toContain(document.querySelectorAll("p")[1]);
    expect(containers).not.toContain(document.querySelectorAll("p")[2]);
  });
});
