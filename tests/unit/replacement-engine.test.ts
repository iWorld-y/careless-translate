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
});
