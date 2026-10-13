// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from "vitest";

import { getDefaultSettings } from "../../src/config/defaults";
import { createReplacementController } from "../../src/content/replacement-controller";
import { createSelectionTrigger } from "../../src/content/selection-trigger";

function firstText(parent: ParentNode): Text {
  const node: Node | null = parent.firstChild;

  if (!(node instanceof Text)) {
    throw new Error("expected a text node");
  }

  return node;
}

function selectNodes(nodes: Text[]): void {
  const range: Range = document.createRange();

  range.setStartBefore(nodes[0]!);
  range.setEndAfter(nodes[nodes.length - 1]!);
  window.getSelection()?.removeAllRanges();
  window.getSelection()?.addRange(range);
}

function createHarness() {
  const sentPayloads: Array<Array<{ paragraphId: string; text: string }>> = [];
  const sendMessage = vi.fn(async (message: unknown) => {
    const request = message as { payload: { paragraphs: Array<{ paragraphId: string; text: string }> } };

    sentPayloads.push(request.payload.paragraphs);

    return {
      paragraphs: request.payload.paragraphs.map((paragraph) => ({
        paragraphId: paragraph.paragraphId,
        replacements: [{ source: paragraph.text.slice(0, 2), target: "english" }],
      })),
    };
  });
  const controller = createReplacementController({
    sendMessage: sendMessage as unknown as (message: unknown) => Promise<unknown>,
    loadSettings: async () => ({ ...getDefaultSettings(), enabled: true }),
  });

  return { controller, sendMessage, sentPayloads };
}

describe("createSelectionTrigger state machine", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    window.getSelection()?.removeAllRanges();
  });

  it("does nothing without a selection and without a remembered region", async () => {
    const { controller, sendMessage } = createHarness();
    document.body.innerHTML = "<article><p>第一段内容</p></article>";
    const trigger = createSelectionTrigger({ controller, pageRoot: document.body });

    await trigger();

    expect(sendMessage).not.toHaveBeenCalled();
    expect(document.body.querySelector("[data-careless-fragment]")).toBeNull();
  });

  it("ignores a collapsed selection entirely", async () => {
    const { controller, sendMessage } = createHarness();
    document.body.innerHTML = "<article><p>第一段内容</p></article>";
    const text: Text = firstText(document.querySelector("p")!);
    const collapsedRange: Range = document.createRange();

    collapsedRange.setStart(text, 2);
    collapsedRange.setEnd(text, 2);
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(collapsedRange);

    const trigger = createSelectionTrigger({ controller, pageRoot: document.body });

    await trigger();

    expect(sendMessage).not.toHaveBeenCalled();
  });

  it("select -> replace -> restore -> replace across repeated presses", async () => {
    const { controller, sentPayloads } = createHarness();
    document.body.innerHTML = "<article><p>第一段内容</p><p>第二段内容</p></article>";
    const firstParagraph: HTMLElement = document.querySelectorAll("p")[0]!;
    const secondParagraph: HTMLElement = document.querySelectorAll("p")[1]!;
    const trigger = createSelectionTrigger({ controller, pageRoot: document.body });

    // 第一次按：框选两个段落 -> 换词
    selectNodes([firstText(firstParagraph), firstText(secondParagraph)]);
    await trigger();

    expect(sentPayloads).toHaveLength(1);
    expect(firstParagraph.querySelector("[data-careless-fragment]")).not.toBeNull();
    expect(secondParagraph.querySelector("[data-careless-fragment]")).not.toBeNull();

    // 第二次按（选区仍记忆，但触发时已塌陷也无妨——走记忆分支）：
    window.getSelection()?.removeAllRanges();
    await trigger();
    expect(firstParagraph.textContent).toBe("第一段内容");
    expect(secondParagraph.textContent).toBe("第二段内容");

    // 第三次按：再次换词
    await trigger();
    expect(sentPayloads).toHaveLength(2);
    expect(firstParagraph.querySelector("[data-careless-fragment]")).not.toBeNull();
  });

  it("remembered region dies when its containers leave the DOM", async () => {
    const { controller, sendMessage } = createHarness();
    document.body.innerHTML = "<article><p>第一段内容</p></article>";
    const paragraph: HTMLElement = document.querySelector("p")!;
    const trigger = createSelectionTrigger({ controller, pageRoot: document.body });

    selectNodes([firstText(paragraph)]);
    await trigger();
    expect(sendMessage).toHaveBeenCalledTimes(1);

    paragraph.remove();
    window.getSelection()?.removeAllRanges();
    await trigger();

    expect(sendMessage).toHaveBeenCalledTimes(1);
  });

  it("re-selecting a new region keeps the old region's replacement intact", async () => {
    const { controller } = createHarness();
    document.body.innerHTML = "<article><p>第一段内容</p><p>第二段内容</p></article>";
    const firstParagraph: HTMLElement = document.querySelectorAll("p")[0]!;
    const secondParagraph: HTMLElement = document.querySelectorAll("p")[1]!;
    const trigger = createSelectionTrigger({ controller, pageRoot: document.body });

    selectNodes([firstText(firstParagraph)]);
    await trigger();
    expect(firstParagraph.querySelector("[data-careless-fragment]")).not.toBeNull();

    selectNodes([firstText(secondParagraph)]);
    await trigger();

    expect(firstParagraph.querySelector("[data-careless-fragment]")).not.toBeNull();
    expect(secondParagraph.querySelector("[data-careless-fragment]")).not.toBeNull();
    expect(document.querySelector(".careless-translate-spinner")).toBeNull();
  });

  it("collectSelectionTextNodes dependency is used for the scan", async () => {
    const { controller, sentPayloads } = createHarness();
    document.body.innerHTML = "<article><p>第一段内容</p></article>";
    const collectSelectionTextNodes = vi.fn(() => [firstText(document.querySelector("p")!)]);
    const trigger = createSelectionTrigger({
      controller,
      pageRoot: document.body,
      collectSelectionTextNodes,
    });

    selectNodes([firstText(document.querySelector("p")!)]);
    await trigger();

    expect(collectSelectionTextNodes).toHaveBeenCalledTimes(1);
    expect(sentPayloads).toHaveLength(1);
  });
});
