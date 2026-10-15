import { describe, expect, it } from "vitest";

import {
  getParagraphReplacementLimit,
  parseConfirmationResponse,
  parseVocabularyPlan,
  sanitizeReplacements,
  truncateReplacements,
} from "../../src/llm/parser";

describe("sanitizeReplacements", () => {
  it("drops invalid replacement items", () => {
    const result = sanitizeReplacements("[]", "原始段落");

    expect(result).toEqual([]);
  });

  it("drops items whose target is an English function word", () => {
    const raw = JSON.stringify([
      { source: "的", target: "of" },
      { source: "科学", target: "science" },
    ]);

    expect(sanitizeReplacements(raw, "的科学与历史")).toEqual([
      { source: "科学", target: "science" },
    ]);
  });
});

describe("parseVocabularyPlan", () => {
  it("builds a mapping and per-paragraph entries from plan entries", () => {
    const raw = JSON.stringify({
      plan: [
        { paragraphId: "p-001", source: "科学", target: "science" },
        { paragraphId: "p-002", source: "科学", target: "science" },
        { paragraphId: "p-002", source: "历史", target: "history" },
      ],
    });

    const plan = parseVocabularyPlan(raw);

    expect(plan.mapping.get("科学")).toBe("science");
    expect(plan.mapping.get("历史")).toBe("history");
    expect(plan.byParagraph.get("p-001")?.planned).toEqual([{ source: "科学", target: "science" }]);
    expect(plan.byParagraph.get("p-002")?.planned).toEqual([
      { source: "科学", target: "science" },
      { source: "历史", target: "history" },
    ]);
    expect(plan.byParagraph.get("p-001")?.confirmed).toBeNull();
  });

  it("keeps the first mapping when the same source maps to conflicting targets", () => {
    const raw = JSON.stringify({
      plan: [
        { paragraphId: "p-001", source: "科学", target: "science" },
        { paragraphId: "p-002", source: "科学", target: "study" },
      ],
    });

    const plan = parseVocabularyPlan(raw);

    expect(plan.mapping.get("科学")).toBe("science");
    expect(plan.byParagraph.get("p-002")?.planned).toEqual([{ source: "科学", target: "science" }]);
  });

  it("drops plan entries with non-Latin or function-word targets", () => {
    const raw = JSON.stringify({
      plan: [
        { paragraphId: "p-001", source: "科学", target: "科学" },
        { paragraphId: "p-001", source: "的", target: "of" },
        { paragraphId: "p-001", source: "历史", target: "history" },
      ],
    });

    const plan = parseVocabularyPlan(raw);

    expect(plan.mapping.has("科学")).toBe(false);
    expect(plan.mapping.has("的")).toBe(false);
    expect(plan.mapping.get("历史")).toBe("history");
  });
});

describe("truncateReplacements", () => {
  it("truncates to the density limit in order", () => {
    const items = [
      { source: "科学", target: "science" },
      { source: "历史", target: "history" },
      { source: "社会", target: "society" },
      { source: "文化", target: "culture" },
    ];
    const longText = "科学历史社会文化发展研究探讨分析讨论交流合作创新进步发展历程记录";

    expect(truncateReplacements(items, longText)).toEqual(items.slice(0, 3));
  });

  it("halves the limit for short paragraphs", () => {
    const items = [
      { source: "科学", target: "science" },
      { source: "历史", target: "history" },
    ];

    expect(getParagraphReplacementLimit("科学历史")).toBe(2);
    expect(truncateReplacements(items, "科学历史")).toEqual(items.slice(0, 2));
  });
});

describe("parseConfirmationResponse", () => {
  it("sanitizes and truncates the paragraph's replacement list", () => {
    const paragraph = { paragraphId: "p-001", text: "科学历史社会文化发展研究探讨分析讨论交流合作创新进步发展历程记录" };
    const raw = JSON.stringify({
      replacements: [
        { source: "科学", target: "science" },
        { source: "不存在", target: "ghost" },
        { source: "历史", target: "history" },
        { source: "社会", target: "society" },
        { source: "文化", target: "culture" },
      ],
    });

    expect(parseConfirmationResponse(raw, paragraph)).toEqual([
      { source: "科学", target: "science" },
      { source: "历史", target: "history" },
      { source: "社会", target: "society" },
    ]);
  });

  it("returns an empty list when the model rejects all candidates", () => {
    const paragraph = { paragraphId: "p-001", text: "科学历史" };

    expect(parseConfirmationResponse(JSON.stringify({ replacements: [] }), paragraph)).toEqual([]);
  });
});
