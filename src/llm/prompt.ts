import type { ParagraphInput } from "../domain/types";
import type { ReplacementRequest } from "../shared/message";

function serializeParagraphs(paragraphs: ParagraphInput[]): string {
  return JSON.stringify(
    paragraphs.map((paragraph: ParagraphInput) => ({
      paragraphId: paragraph.paragraphId,
      text: paragraph.text,
    })),
  );
}

export function buildReplacementPrompt(request: ReplacementRequest): string {
  return [
    "You are preparing vocabulary replacement suggestions for a browser extension.",
    `Difficulty: ${request.difficulty}`,
    `Density: ${request.density}`,
    "Return strict JSON only.",
    "Do not translate full sentences.",
    "Do not replace names, brands, numbers, URLs, email addresses, or code.",
    "Respond with an object shaped as {\"paragraphs\":[{\"paragraphId\":string,\"replacements\":[{\"source\":string,\"target\":string,\"level\":string}]}]}.",
    `Paragraphs: ${serializeParagraphs(request.paragraphs)}`,
  ].join("\n");
}
