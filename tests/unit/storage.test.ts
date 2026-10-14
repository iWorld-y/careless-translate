import { describe, expect, it } from "vitest";

import { getDefaultSettings } from "../../src/config/defaults";

describe("getDefaultSettings", () => {
  it("returns MVP default settings", () => {
    expect(getDefaultSettings().difficulty).toBe("intermediate");
    expect(getDefaultSettings().density).toBe("medium");
    expect(getDefaultSettings().enabled).toBe(true);
  });
});
