// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from "vitest";

import { getDefaultSettings } from "../../src/config/defaults";
import { createReplacementController } from "../../src/content/replacement-controller";
import { applyReplacementPlan } from "../../src/content/replacement-engine";
import { createSelectionTrigger } from "../../src/content/selection-trigger";
import type { ReplacementResponse } from "../../src/shared/message";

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
  const sendMessage = vi.fn(async (message: unknown): Promise<ReplacementResponse> => {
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

describe("createSelectionTrigger alternating page mode", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    window.getSelection()?.removeAllRanges();
  });

  it("does nothing without a selection and without a remembered region", async () => {
    const { controller, sendMessage } = createHarness();
    buildPage(1);
    const { toggle: trigger } = createSelectionTrigger({ controller, pageRoot: document.body });

    await trigger();

    expect(sendMessage).not.toHaveBeenCalled();
    expect(document.body.querySelector("[data-careless-fragment]")).toBeNull();
  });

  it("accumulates replacements across separate selections", async () => {
    const { controller, sentPayloads } = createHarness();
    const [first, second]: HTMLElement[] = buildPage(2);
    const { toggle: trigger } = createSelectionTrigger({ controller, pageRoot: document.body });

    selectNodes([firstText(first)]);
    await trigger();
    expect(first.querySelector("[data-careless-fragment]")).not.toBeNull();
    expect(second.querySelector("[data-careless-fragment]")).toBeNull();

    window.getSelection()?.removeAllRanges();
    await trigger();
    selectNodes([firstText(second)]);
    await trigger();
    expect(sentPayloads).toHaveLength(2);
    expect(first.querySelector("[data-careless-fragment]")).not.toBeNull();
    expect(second.querySelector("[data-careless-fragment]")).not.toBeNull();
  });

  it("re-selecting a replaced paragraph on an even press restores the whole remembered group", async () => {
    const { controller, sentPayloads } = createHarness();
    const [first, second]: HTMLElement[] = buildPage(2);
    const { toggle: trigger } = createSelectionTrigger({ controller, pageRoot: document.body });

    selectNodes([firstText(first)]);
    await trigger();
    window.getSelection()?.removeAllRanges();
    await trigger();
    selectNodes([firstText(second)]);
    await trigger();

    // 第四次按键始终还原整个累计范围，即使选区只包含 A 内部的 token。
    const tokenText: Text = firstText(first.querySelector("span[data-careless-fragment] span")!);
    selectNodes([tokenText]);
    await trigger();

    expect(first.textContent).toBe("第1段内容");
    expect(second.textContent).toBe("第2段内容");
    expect(sentPayloads).toHaveLength(2);
  });

  it("alternates the whole group for six presses without additional replacement requests", async () => {
    const { controller, sentPayloads, reshowPayloads, sendMessage } = createHarness();
    const [first, second]: HTMLElement[] = buildPage(2);
    const { toggle: trigger } = createSelectionTrigger({ controller, pageRoot: document.body });

    selectNodes([firstText(first), firstText(second)]);
    await trigger();
    window.getSelection()?.removeAllRanges();

    // 第二次按：全部复原。
    await trigger();
    expect(first.textContent).toBe("第1段内容");
    expect(second.textContent).toBe("第2段内容");

    // 第三次按：全部重显，且只发 reshow 请求。
    const replaceCalls: number = sentPayloads.length;
    await trigger();
    expect(reshowPayloads).toHaveLength(1);
    expect(reshowPayloads[0]).toHaveLength(2);
    expect(sentPayloads).toHaveLength(replaceCalls);
    expect(first.querySelector("[data-careless-fragment]")).not.toBeNull();
    expect(second.querySelector("[data-careless-fragment]")).not.toBeNull();

    // 第四、五、六次继续固定交替。
    await trigger();
    expect(first.textContent).toBe("第1段内容");
    expect(second.textContent).toBe("第2段内容");
    await trigger();
    expect(first.querySelector("[data-careless-fragment]")).not.toBeNull();
    expect(second.querySelector("[data-careless-fragment]")).not.toBeNull();
    await trigger();
    expect(first.textContent).toBe("第1段内容");
    expect(second.textContent).toBe("第2段内容");
    expect(sendMessage).toHaveBeenCalledTimes(3);
  });

  it("an even press restores the previous group instead of replacing a new selection", async () => {
    const { controller, sentPayloads } = createHarness();
    const [first, second]: HTMLElement[] = buildPage(2);
    const { toggle: trigger } = createSelectionTrigger({ controller, pageRoot: document.body });

    selectNodes([firstText(first)]);
    await trigger();
    selectNodes([firstText(second)]);
    await trigger();

    expect(first.textContent).toBe("第1段内容");
    expect(second.textContent).toBe("第2段内容");
    expect(sentPayloads).toHaveLength(1);
  });

  it("restores again after replacing a new selection from the original phase", async () => {
    const { controller } = createHarness();
    const [first, second]: HTMLElement[] = buildPage(2);
    const { toggle: trigger } = createSelectionTrigger({ controller, pageRoot: document.body });

    selectNodes([firstText(first)]);
    await trigger();
    window.getSelection()?.removeAllRanges();
    await trigger();
    selectNodes([firstText(first), firstText(second)]);
    await trigger();
    expect(document.querySelectorAll("[data-careless-fragment]")).toHaveLength(2);
    window.getSelection()?.removeAllRanges();
    await trigger();

    expect(first.textContent).toBe("第1段内容");
    expect(second.textContent).toBe("第2段内容");
    await trigger();
    expect(document.querySelectorAll("[data-careless-fragment]")).toHaveLength(2);
    await trigger();
    expect(document.querySelectorAll("[data-careless-fragment]")).toHaveLength(0);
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
    const { toggle: trigger } = createSelectionTrigger({ controller, pageRoot: document.body });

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
    await trigger();
    await trigger();
    expect(reshowPayloads).toHaveLength(1);
  });

  it("replace failure keeps the paragraph out of the accumulate set", async () => {
    const sendMessage = vi.fn(async () => ({ paragraphs: [], error: "模型调用失败" }));
    const controller = createReplacementController({
      sendMessage: sendMessage as unknown as (message: unknown) => Promise<unknown>,
      loadSettings: async () => ({ ...getDefaultSettings(), enabled: true }),
    });
    const [first]: HTMLElement[] = buildPage(1);
    const { toggle: trigger } = createSelectionTrigger({ controller, pageRoot: document.body });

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
    const { toggle: trigger } = createSelectionTrigger({ controller, pageRoot: document.body });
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
    const { toggle: trigger } = createSelectionTrigger({ controller, pageRoot: document.body });

    selectNodes([firstText(first)]);
    await trigger();
    expect(sendMessage).toHaveBeenCalledTimes(1);

    first.remove();
    window.getSelection()?.removeAllRanges();
    await trigger();

    expect(sendMessage).toHaveBeenCalledTimes(1);
  });

  it("starts a new selection with replacement when the old group has left the DOM", async () => {
    const { controller, sentPayloads } = createHarness();
    const [first, second]: HTMLElement[] = buildPage(2);
    const { toggle: trigger } = createSelectionTrigger({ controller, pageRoot: document.body });

    selectNodes([firstText(first)]);
    await trigger();
    first.remove();
    selectNodes([firstText(second)]);
    await trigger();

    expect(second.querySelector("[data-careless-fragment]")).not.toBeNull();
    expect(sentPayloads).toHaveLength(2);
    await trigger();
    expect(second.textContent).toBe("第2段内容");
  });

  it("collectSelectionTextNodes dependency is used for the scan", async () => {
    const { controller, sentPayloads } = createHarness();
    buildPage(1);
    const collectSelectionTextNodes = vi.fn(() => [firstText(document.querySelector("p")!)]);
    const { toggle: trigger } = createSelectionTrigger({
      controller,
      pageRoot: document.body,
      collectSelectionTextNodes,
    });

    selectNodes([firstText(document.querySelector("p")!)]);
    await trigger();

    expect(collectSelectionTextNodes).toHaveBeenCalledTimes(1);
    expect(sentPayloads).toHaveLength(1);
  });

  it("restores and reshows dynamically replaced paragraphs with the selected group", async () => {
    const { controller, sentPayloads, reshowPayloads } = createHarness();
    const [first]: HTMLElement[] = buildPage(1);
    const trigger = createSelectionTrigger({ controller, pageRoot: document.body });

    selectNodes([firstText(first)]);
    await trigger.toggle();
    const dynamic: HTMLParagraphElement = document.createElement("p");
    dynamic.textContent = "动态段落内容";
    first.after(dynamic);
    await trigger.replaceDynamicContent([dynamic]);
    expect(document.querySelectorAll("[data-careless-fragment]")).toHaveLength(2);

    window.getSelection()?.removeAllRanges();
    await trigger.toggle();
    expect(first.textContent).toBe("第1段内容");
    expect(dynamic.textContent).toBe("动态段落内容");
    // 模拟还原引发的 DOM 观察回调，不得再次自动换词。
    await trigger.replaceDynamicContent([first, dynamic]);
    expect(sentPayloads).toHaveLength(2);
    expect(document.querySelectorAll("[data-careless-fragment]")).toHaveLength(0);

    await trigger.toggle();
    expect(reshowPayloads[0]).toHaveLength(2);
    expect(document.querySelectorAll("[data-careless-fragment]")).toHaveLength(2);
    await trigger.toggle();
    expect(document.querySelectorAll("[data-careless-fragment]")).toHaveLength(0);
  });

  it("leaves dynamically added paragraphs untouched in original mode", async () => {
    const { controller, sendMessage } = createHarness();
    const [first]: HTMLElement[] = buildPage(1);
    const trigger = createSelectionTrigger({ controller, pageRoot: document.body });
    const dynamic: HTMLParagraphElement = document.createElement("p");
    dynamic.textContent = "动态段落内容";
    first.after(dynamic);

    await trigger.replaceDynamicContent([dynamic]);
    expect(sendMessage).not.toHaveBeenCalled();
    expect(dynamic.textContent).toBe("动态段落内容");
  });

  it("does not restore replacements outside the remembered group", async () => {
    const { controller } = createHarness();
    const [first, second]: HTMLElement[] = buildPage(2);
    const { toggle: trigger } = createSelectionTrigger({ controller, pageRoot: document.body });
    applyReplacementPlan(second, [{ source: "第2", target: "outside" }]);

    selectNodes([firstText(first)]);
    await trigger();
    window.getSelection()?.removeAllRanges();
    await trigger();

    expect(first.textContent).toBe("第1段内容");
    expect(second.querySelector("[data-careless-fragment]")).not.toBeNull();
  });

  it("keeps the third press queued while a cancelled first request finishes", async () => {
    const { controller, sendMessage, reshowPayloads } = createHarness();
    const [first]: HTMLElement[] = buildPage(1);
    const trigger = createSelectionTrigger({ controller, pageRoot: document.body });
    let resolveResponse!: (value: ReplacementResponse) => void;
    const response: Promise<ReplacementResponse> = new Promise((resolve) => {
      resolveResponse = resolve;
    });
    sendMessage.mockImplementationOnce(async () => response);

    selectNodes([firstText(first)]);
    const firstPress: Promise<void> = trigger.toggle();
    await vi.waitFor(() => expect(sendMessage).toHaveBeenCalledOnce());
    window.getSelection()?.removeAllRanges();
    await trigger.toggle();
    const spinnerAfterRestore: Element | null = document.querySelector(".careless-translate-spinner");
    const thirdPress: Promise<void> = trigger.toggle();

    resolveResponse({
      paragraphs: [{ paragraphId: "p-001", replacements: [{ source: "第1", target: "english" }] }],
    });
    await Promise.all([firstPress, thirdPress]);

    expect(spinnerAfterRestore).toBeNull();
    expect(first.querySelector("[data-careless-fragment]")).not.toBeNull();
    expect(reshowPayloads).toHaveLength(1);
    expect(sendMessage).toHaveBeenCalledTimes(2);
    await trigger.toggle();
    expect(first.textContent).toBe("第1段内容");
  });

  it("keeps original text after four rapid presses and can reshow on the fifth", async () => {
    const { controller, sendMessage } = createHarness();
    const [first]: HTMLElement[] = buildPage(1);
    const trigger = createSelectionTrigger({ controller, pageRoot: document.body });
    let resolveResponse!: (value: ReplacementResponse) => void;
    const response: Promise<ReplacementResponse> = new Promise((resolve) => {
      resolveResponse = resolve;
    });
    sendMessage.mockImplementationOnce(async () => response);

    selectNodes([firstText(first)]);
    const firstPress: Promise<void> = trigger.toggle();
    await vi.waitFor(() => expect(sendMessage).toHaveBeenCalledOnce());
    window.getSelection()?.removeAllRanges();
    await trigger.toggle();
    const thirdPress: Promise<void> = trigger.toggle();
    await trigger.toggle();
    resolveResponse({
      paragraphs: [{ paragraphId: "p-001", replacements: [{ source: "第1", target: "english" }] }],
    });
    await Promise.all([firstPress, thirdPress]);

    expect(first.textContent).toBe("第1段内容");
    expect(sendMessage).toHaveBeenCalledOnce();
    await trigger.toggle();
    expect(first.querySelector("[data-careless-fragment]")).not.toBeNull();
    await trigger.toggle();
    expect(first.textContent).toBe("第1段内容");
  });

  it("keeps dynamic replacement enabled after an explicit whole-page mixed mode", async () => {
    const { controller } = createHarness();
    const [first]: HTMLElement[] = buildPage(1);
    const trigger = createSelectionTrigger({ controller, pageRoot: document.body });
    await trigger.setPageMode("mixed");
    const dynamic: HTMLParagraphElement = document.createElement("p");
    dynamic.textContent = "动态段落内容";
    first.after(dynamic);
    await trigger.replaceDynamicContent([dynamic]);

    expect(document.querySelectorAll("[data-careless-fragment]")).toHaveLength(2);
    await trigger.toggle();
    expect(document.querySelectorAll("[data-careless-fragment]")).toHaveLength(0);
    await trigger.toggle();
    expect(document.querySelectorAll("[data-careless-fragment]")).toHaveLength(2);
  });

  it("an explicit original mode stops dynamic replacement and preserves the remembered group", async () => {
    const { controller, sentPayloads } = createHarness();
    const [first]: HTMLElement[] = buildPage(1);
    const trigger = createSelectionTrigger({ controller, pageRoot: document.body });
    await trigger.setPageMode("mixed");
    await trigger.setPageMode("original");
    await trigger.replaceDynamicContent([first]);

    expect(first.textContent).toBe("第1段内容");
    expect(sentPayloads).toHaveLength(1);
    await trigger.toggle();
    expect(first.querySelector("[data-careless-fragment]")).not.toBeNull();
  });
});
