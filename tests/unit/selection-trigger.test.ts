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
  const reshowPayloads: Array<Array<{ paragraphId: string; text: string }>> = [];
  const sendMessage = vi.fn(async (message: unknown) => {
    const request = message as {
      payload: { paragraphs: Array<{ paragraphId: string; text: string }>; source?: string };
    };

    if (request.payload.source === "reshow") {
      reshowPayloads.push(request.payload.paragraphs);

      return {
        paragraphs: request.payload.paragraphs.map((paragraph) => ({
          paragraphId: paragraph.paragraphId,
          replacements: [{ source: paragraph.text.slice(0, 2), target: "english" }],
        })),
      };
    }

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

  return { controller, sendMessage, sentPayloads, reshowPayloads };
}

function buildPage(paragraphCount: number = 2): HTMLElement[] {
  const paragraphs: string[] = Array.from(
    { length: paragraphCount },
    (_: unknown, index: number): string => `<p>第${index + 1}段内容</p>`,
  );

  document.body.innerHTML = `<article>${paragraphs.join("")}</article>`;

  return [...document.querySelectorAll("p")] as HTMLElement[];
}

describe("createSelectionTrigger cumulative state machine", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    window.getSelection()?.removeAllRanges();
  });

  it("does nothing without a selection and without a remembered region", async () => {
    const { controller, sendMessage } = createHarness();
    buildPage(1);
    const trigger = createSelectionTrigger({ controller, pageRoot: document.body });

    await trigger();

    expect(sendMessage).not.toHaveBeenCalled();
    expect(document.body.querySelector("[data-careless-fragment]")).toBeNull();
  });

  it("accumulates replacements across separate selections", async () => {
    const { controller, sentPayloads } = createHarness();
    const [first, second]: HTMLElement[] = buildPage(2);
    const trigger = createSelectionTrigger({ controller, pageRoot: document.body });

    selectNodes([firstText(first)]);
    await trigger();
    expect(first.querySelector("[data-careless-fragment]")).not.toBeNull();
    expect(second.querySelector("[data-careless-fragment]")).toBeNull();

    selectNodes([firstText(second)]);
    await trigger();
    expect(sentPayloads).toHaveLength(2);
    expect(first.querySelector("[data-careless-fragment]")).not.toBeNull();
    expect(second.querySelector("[data-careless-fragment]")).not.toBeNull();
  });

  it("re-selecting a replaced paragraph restores only that paragraph", async () => {
    const { controller, sentPayloads } = createHarness();
    const [first, second]: HTMLElement[] = buildPage(2);
    const trigger = createSelectionTrigger({ controller, pageRoot: document.body });

    selectNodes([firstText(first)]);
    await trigger();
    selectNodes([firstText(second)]);
    await trigger();

    // 重新框选段落 A（token 内部）→ 只还原 A，B 保持
    const tokenText: Text = firstText(first.querySelector("span[data-careless-fragment] span")!);
    selectNodes([tokenText]);
    await trigger();

    expect(first.textContent).toBe("第1段内容");
    expect(second.querySelector("[data-careless-fragment]")).not.toBeNull();
    expect(sentPayloads).toHaveLength(2);
  });

  it("press without selection restores all accumulated paragraphs, next press reshows from cache", async () => {
    const { controller, sentPayloads, reshowPayloads, sendMessage } = createHarness();
    const [first, second]: HTMLElement[] = buildPage(2);
    const trigger = createSelectionTrigger({ controller, pageRoot: document.body });

    selectNodes([firstText(first)]);
    await trigger();
    window.getSelection()?.removeAllRanges();
    selectNodes([firstText(second)]);
    await trigger();
    window.getSelection()?.removeAllRanges();

    // 第三次按：全部复原
    await trigger();
    expect(first.textContent).toBe("第1段内容");
    expect(second.textContent).toBe("第2段内容");

    // 第四次按：全部重显，且只发 reshow 请求（缓存路径，无换词请求）
    const replaceCalls: number = sentPayloads.length;
    await trigger();
    expect(reshowPayloads).toHaveLength(1);
    expect(reshowPayloads[0]).toHaveLength(2);
    expect(sentPayloads).toHaveLength(replaceCalls);
    expect(first.querySelector("[data-careless-fragment]")).not.toBeNull();
    expect(second.querySelector("[data-careless-fragment]")).not.toBeNull();

    // 第五次按：再次全部复原（继续翻转）
    await trigger();
    expect(first.textContent).toBe("第1段内容");
    expect(second.textContent).toBe("第2段内容");
    expect(sendMessage).toHaveBeenCalledTimes(3);
  });

  it("reshow with cache miss keeps paragraphs restored and drops them from reshow set", async () => {
    const reshowPayloads: Array<Array<{ paragraphId: string; text: string }>> = [];
    const sendMessage = vi.fn(async (message: unknown) => {
      const request = message as {
        payload: { paragraphs: Array<{ paragraphId: string; text: string }>; source?: string };
      };

      if (request.payload.source === "reshow") {
        reshowPayloads.push(request.payload.paragraphs);

        return {
          paragraphs: request.payload.paragraphs.map((paragraph) => ({
            paragraphId: paragraph.paragraphId,
            replacements: [],
          })),
        };
      }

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
    const [first]: HTMLElement[] = buildPage(1);
    const trigger = createSelectionTrigger({ controller, pageRoot: document.body });

    selectNodes([firstText(first)]);
    await trigger();
    window.getSelection()?.removeAllRanges();

    // 复原
    await trigger();
    // 重显未命中：保持原文，不出现加载动图
    await trigger();

    expect(first.textContent).toBe("第1段内容");
    expect(reshowPayloads).toHaveLength(1);
    expect(document.querySelector(".careless-translate-spinner")).toBeNull();
  });

  it("replace failure keeps the paragraph out of the accumulate set", async () => {
    const sendMessage = vi.fn(async () => ({ paragraphs: [], error: "模型调用失败" }));
    const controller = createReplacementController({
      sendMessage: sendMessage as unknown as (message: unknown) => Promise<unknown>,
      loadSettings: async () => ({ ...getDefaultSettings(), enabled: true }),
    });
    const [first]: HTMLElement[] = buildPage(1);
    const trigger = createSelectionTrigger({ controller, pageRoot: document.body });

    selectNodes([firstText(first)]);
    await trigger();
    window.getSelection()?.removeAllRanges();

    // 换词失败：无新框选按键不做任何复原动作（该段不在集合内）
    await trigger();

    expect(first.textContent).toBe("第1段内容");
  });

  it("selection over a non-replaceable region does nothing", async () => {
    const { controller, sendMessage } = createHarness();
    document.body.innerHTML = "<article><p>正文</p></article>";
    const trigger = createSelectionTrigger({ controller, pageRoot: document.body });
    const paragraph: HTMLElement = document.querySelector("p")!;
    const range: Range = document.createRange();

    // 选区塌陷视为无新框选，且无记忆区域 → 不动作
    range.setStart(firstText(paragraph), 0);
    range.setEnd(firstText(paragraph), 0);
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(range);
    await trigger();

    expect(sendMessage).not.toHaveBeenCalled();
  });

  it("remembered region dies when its containers leave the DOM", async () => {
    const { controller, sendMessage } = createHarness();
    const [first]: HTMLElement[] = buildPage(1);
    const trigger = createSelectionTrigger({ controller, pageRoot: document.body });

    selectNodes([firstText(first)]);
    await trigger();
    expect(sendMessage).toHaveBeenCalledTimes(1);

    first.remove();
    window.getSelection()?.removeAllRanges();
    await trigger();

    expect(sendMessage).toHaveBeenCalledTimes(1);
  });

  it("collectSelectionTextNodes dependency is used for the scan", async () => {
    const { controller, sentPayloads } = createHarness();
    buildPage(1);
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
