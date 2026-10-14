// @vitest-environment jsdom

import { describe, expect, it } from "vitest";

import { applyReplacementPlan } from "../../src/content/replacement-engine";

describe("applyReplacementPlan", () => {
  it("replaces target text with metadata span", () => {
    const host: HTMLParagraphElement = document.createElement("p");

    host.textContent = "给出技术方案";

    applyReplacementPlan(host, [{ source: "技术方案", target: "technical solution" }], "p-001");

    expect(host.querySelector('[data-cn="技术方案"]')?.textContent).toBe("technical solution");
    expect(host.querySelector('[data-paragraph-id="p-001"]')).not.toBeNull();
  });

  it("inserts a space between adjacent replacement tokens", () => {
    const host: HTMLParagraphElement = document.createElement("p");

    host.textContent = "科学历史";

    applyReplacementPlan(host, [
      { source: "科学", target: "science" },
      { source: "历史", target: "history" },
    ], "p-001");

    expect(host.textContent).toBe("science history");
  });

  it("inserts a space between a token and an adjacent latin letter or digit", () => {
    const host: HTMLParagraphElement = document.createElement("p");

    host.textContent = "存世50本";

    applyReplacementPlan(host, [{ source: "存世", target: "survive" }], "p-001");

    expect(host.textContent).toBe("survive 50本");
  });

  it("does not insert a space between a token and adjacent CJK characters", () => {
    const host: HTMLParagraphElement = document.createElement("p");

    host.textContent = "学点科学吧";

    applyReplacementPlan(host, [{ source: "科学", target: "science" }], "p-001");

    expect(host.textContent).toBe("学点 science 吧");
  });

  it("does not insert a space between a token and adjacent punctuation", () => {
    const host: HTMLParagraphElement = document.createElement("p");

    host.textContent = "这是科学。";

    applyReplacementPlan(host, [{ source: "科学", target: "science" }], "p-001");

    expect(host.textContent).toBe("这是 science。");
  });

  it("restores original text without the inserted spaces", () => {
    const host: HTMLParagraphElement = document.createElement("p");

    host.textContent = "科学历史";

    applyReplacementPlan(host, [
      { source: "科学", target: "science" },
      { source: "历史", target: "history" },
    ], "p-001");

    const fragment: HTMLElement | null = host.querySelector("[data-careless-fragment]");
    const originalText: string = fragment?.getAttribute("data-careless-original-text") ?? "";

    expect(originalText).toBe("科学历史");
  });
});
