// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from "vitest";

import { createReplacementController } from "../../src/content/replacement-controller";
import { applyReplacementPlan } from "../../src/content/replacement-engine";
import type { ExtensionSettings } from "../../src/domain/types";
import { getDefaultSettings } from "../../src/config/defaults";

const settings: ExtensionSettings = getDefaultSettings();
function createDeps() {
  const sentPayloads: Array<Array<{ paragraphId: string; text: string }>> = [];
  const sendMessage = vi.fn(async (message: unknown) => {
    const request = message as { payload: { paragraphs: Array<{ paragraphId: string; text: string }> } };

    sentPayloads.push(request.payload.paragraphs);

    return {
      paragraphs: request.payload.paragraphs.map((paragraph) => ({
        paragraphId: paragraph.paragraphId,
        replacements: [
          { source: paragraph.text.slice(0, 2), target: "english" },
        ],
      })),
    };
  });
  const controller = createReplacementController({
    sendMessage: sendMessage as unknown as (message: unknown) => Promise<unknown>,
    loadSettings: async () => settings,
  });

  return { controller, sendMessage, sentPayloads };
}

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

function buildPage(): { first: HTMLElement; second: HTMLElement; root: HTMLElement } {
  document.body.innerHTML = "<article><p>第一段内容</p><p>第二段内容</p></article>";
  const paragraphs: NodeListOf<HTMLElement> = document.querySelectorAll("p");

  return { first: paragraphs[0]!, second: paragraphs[1]!, root: document.body };
}

describe("createReplacementController", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    window.getSelection()?.removeAllRanges();
  });

  it("replaces only the selected paragraph containers", async () => {
    const { controller, sentPayloads } = createDeps();
    const page = buildPage();

    selectNodes([firstText(page.first)]);
    await controller.scanAndReplace([page.first], "http://localhost/page");

    expect(sentPayloads).toHaveLength(1);
    expect(sentPayloads[0]).toHaveLength(1);
    expect(sentPayloads[0]![0]!.text).toBe("第一段内容");
    expect(page.first.querySelector("[data-careless-fragment]")).not.toBeNull();
    expect(page.second.querySelector("[data-careless-fragment]")).toBeNull();
  });

  it("skips already replaced containers on scan", async () => {
    const { controller, sendMessage } = createDeps();
    const page = buildPage();

    applyReplacementPlan(page.first, [{ source: "第一段", target: "english" }], "p-001");
    await controller.scanAndReplace([page.first], "http://localhost/page");

    expect(sendMessage).not.toHaveBeenCalled();
  });

  it("clears spinners after replacement finishes", async () => {
    const { controller } = createDeps();
    const page = buildPage();

    await controller.scanAndReplace([page.first], "http://localhost/page");

    expect(page.first.querySelector(".careless-translate-spinner")).toBeNull();
  });

  it("keeps original text when the request reports an error", async () => {
    const sendMessage = vi.fn(async () => ({ paragraphs: [], error: "模型调用失败" }));
    const controller = createReplacementController({
      sendMessage: sendMessage as unknown as (message: unknown) => Promise<unknown>,
      loadSettings: async () => settings,
    });
    const page = buildPage();

    await controller.scanAndReplace([page.first], "http://localhost/page");

    expect(page.first.textContent).toBe("第一段内容");
    expect(page.first.querySelector(".careless-translate-spinner")).toBeNull();
  });

  it("toggles region between replaced and restored across repeated triggers", async () => {
    const { controller } = createDeps();
    const page = buildPage();
    const region: HTMLElement[] = [page.first, page.second];

    // 换词
    await controller.scanAndReplace(region, "http://localhost/page");
    expect(controller.regionHasReplacement(region)).toBe(true);

    // 再按：还原
    controller.restoreRegion(region);
    expect(controller.regionHasReplacement(region)).toBe(false);
    expect(page.first.textContent).toBe("第一段内容");
    expect(page.second.textContent).toBe("第二段内容");

    // 再按：再次换词
    await controller.scanAndReplace(region, "http://localhost/page");
    expect(controller.regionHasReplacement(region)).toBe(true);
  });

  it("returns the containers where replacements were applied", async () => {
    const { controller } = createDeps();
    const page = buildPage();

    const applied: HTMLElement[] = await controller.scanAndReplace(
      [page.first, page.second],
      "http://localhost/page",
    );

    expect(applied).toEqual([page.first, page.second]);

    const appliedAfterError: HTMLElement[] = await controller.scanAndReplace([], "http://localhost/page");

    expect(appliedAfterError).toEqual([]);
  });

  it("restoreRegion does not touch content outside the region", async () => {
    const { controller } = createDeps();
    const page = buildPage();

    applyReplacementPlan(page.second, [{ source: "第二段", target: "english" }], "p-002");
    controller.restoreRegion([page.first]);

    expect(page.second.querySelector("[data-careless-fragment]")).not.toBeNull();
  });

  it("disabled settings prevent any scan or message", async () => {
    const { controller, sendMessage } = createDeps();
    const page = buildPage();
    const disabled: ExtensionSettings = { ...settings, enabled: false };
    const disabledController = createReplacementController({
      sendMessage: sendMessage as unknown as (message: unknown) => Promise<unknown>,
      loadSettings: async () => disabled,
    });

    await disabledController.scanAndReplace([page.first], "http://localhost/page");

    expect(sendMessage).not.toHaveBeenCalled();
    expect(controller).toBeDefined();
  });
});
