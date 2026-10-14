// @vitest-environment jsdom

import { describe, expect, it } from "vitest";

import { applyReplacementPlan } from "../../src/content/replacement-engine";
import { restoreAll } from "../../src/content/restore-manager";

describe("restoreAll", () => {
  it("restores original text from replacement fragments", () => {
    const host: HTMLParagraphElement = document.createElement("p");

    host.textContent = "给出技术方案";
    applyReplacementPlan(host, [{ source: "技术方案", target: "technical solution" }], "p-001");

    restoreAll(host);

    expect(host.textContent).toBe("给出技术方案");
    expect(host.querySelector("[data-cn]")).toBeNull();
  });
});
