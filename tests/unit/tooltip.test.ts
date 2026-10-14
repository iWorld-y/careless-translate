// @vitest-environment jsdom

import { describe, expect, it } from "vitest";

import { ensureTooltip } from "../../src/content/tooltip";

describe("ensureTooltip", () => {
  it("mounts a single tooltip host across repeated calls", () => {
    ensureTooltip().mount();
    ensureTooltip().mount();

    const hosts = document.querySelectorAll("#careless-translate-tooltip-host");

    expect(hosts).toHaveLength(1);
    expect(hosts[0]?.shadowRoot?.querySelectorAll(".tooltip")).toHaveLength(1);
  });
});
