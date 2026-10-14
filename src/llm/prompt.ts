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
    "You are preparing vocabulary replacement suggestions for a Chinese reading tool.",
    "The page text is Chinese. For every replacement, `source` is a Chinese word from the paragraph and `target` MUST be an English word or short English phrase (Latin letters only).",
    "NEVER use Chinese (or any non-Latin script) as the `target`. Replacing Chinese with Chinese is forbidden.",
    "Pick everyday English words a learner could remember; keep them simple at lower difficulty levels.",
    `Difficulty: ${request.difficulty} (basic/intermediate/advanced/professional).`,
    `Density: ${request.density} (low/medium/high) — how many words per paragraph to replace.`,
    "Return strict JSON only.",
    "Do not translate full sentences.",
    "Do not replace names, brands, numbers, URLs, email addresses, or code.",
    "Respond with an object shaped as {\"paragraphs\":[{\"paragraphId\":string,\"replacements\":[{\"source\":string,\"target\":string,\"level\":string}]}]}.",
    `Paragraphs: ${serializeParagraphs(request.paragraphs)}`,
  ].join("\n");
}
