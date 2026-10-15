import { describe, expect, it } from "vitest";

import { buildConfirmationPrompt, buildPlanningPrompt } from "../../src/llm/prompt";
import type { ParagraphInput } from "../../src/domain/types";

const PARAGRAPHS: ParagraphInput[] = [
  { paragraphId: "p-001", text: "科学历史很有趣。" },
];

describe("buildPlanningPrompt", () => {
  it("includes guessability, content-word, and mapping-consistency constraints", () => {
    const prompt = buildPlanningPrompt(PARAGRAPHS);

    expect(prompt).toContain("infer from the surrounding Chinese context");
    expect(prompt).toContain("Content words only");
    expect(prompt).toContain("same Chinese word must always map to the same English word");
    expect(prompt).toContain("NEVER use Chinese or any non-Latin script as `target`");
  });

  it("serializes paragraphs as JSON payload", () => {
    const prompt = buildPlanningPrompt(PARAGRAPHS);

    expect(prompt).toContain(JSON.stringify({ paragraphId: "p-001", text: "科学历史很有趣。" }));
  });
});

describe("buildConfirmationPrompt", () => {
  it("includes the paragraph and candidate mappings", () => {
    const prompt = buildConfirmationPrompt(PARAGRAPHS[0]!, [{ source: "科学", target: "science" }]);

    expect(prompt).toContain(JSON.stringify(PARAGRAPHS[0]));
    expect(prompt).toContain(JSON.stringify([{ source: "科学", target: "science" }]));
    expect(prompt).toContain("drop candidates that do not fit");
  });
});
