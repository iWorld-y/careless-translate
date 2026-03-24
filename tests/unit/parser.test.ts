import { describe, expect, it } from "vitest";

import { sanitizeReplacements } from "../../src/llm/parser";

describe("sanitizeReplacements", () => {
  it("drops invalid replacement items", () => {
    const result = sanitizeReplacements("[]", "原始段落");

    expect(result).toEqual([]);
  });
});
