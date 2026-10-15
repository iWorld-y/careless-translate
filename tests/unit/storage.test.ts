import { describe, expect, it } from "vitest";

import { getDefaultSettings } from "../../src/config/defaults";

describe("getDefaultSettings", () => {
  it("returns default settings without difficulty or density", () => {
    const settings = getDefaultSettings();

    expect(settings.enabled).toBe(true);
    expect("difficulty" in settings).toBe(false);
    expect("density" in settings).toBe(false);
  });
});
