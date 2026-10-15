import type { ParagraphInput, ReplacementItem } from "../domain/types";

function serializeParagraphs(paragraphs: ParagraphInput[]): string {
  return JSON.stringify(
    paragraphs.map((paragraph: ParagraphInput) => ({
      paragraphId: paragraph.paragraphId,
      text: paragraph.text,
    })),
  );
}

export function buildPlanningPrompt(paragraphs: ParagraphInput[]): string {
  return [
    "You are a vocabulary planner for a Chinese reading tool that inserts English words into Chinese text for incidental vocabulary learning.",
    "Input is a list of Chinese paragraphs. Choose Chinese words whose meanings a reader CAN infer from the surrounding Chinese context, and plan an English replacement word for each.",
    "Selection rules, in priority order:",
    "1. Guessability first: only pick words whose meaning is inferable from the surrounding sentence context. If the meaning cannot be guessed from context, do not pick it.",
    "2. Content words only: prefer nouns, verbs, and adjectives. NEVER pick function words (的/了/着/但是/以及/因为/所以 or similar).",
    "3. Prefer polysemous words (multiple meanings) when context makes one sense clear, so the reader must evaluate the meaning against context.",
    "4. The same Chinese word must always map to the same English word across all paragraphs.",
    "5. Each `target` MUST be an everyday English word or short English phrase (Latin letters only). NEVER use Chinese or any non-Latin script as `target`.",
    "6. Do not pick names, brands, numbers, URLs, email addresses, or code.",
    "Do not translate full sentences. Keep total replacements modest: a few words per paragraph at most.",
    "Respond with strict JSON only, shaped as {\"plan\":[{\"paragraphId\":string,\"source\":string,\"target\":string}]}.",
    `Paragraphs: ${serializeParagraphs(paragraphs)}`,
  ].join("\n");
}

export function buildConfirmationPrompt(paragraph: ParagraphInput, candidates: ReplacementItem[]): string {
  return [
    "You are finalizing vocabulary replacements for one Chinese paragraph in a reading tool.",
    "You are given candidate mappings (Chinese source word → English target word) planned from a wider context. For this paragraph:",
    "- Keep a candidate only if the English word fits the paragraph context and a reader could infer its meaning from the surrounding Chinese text.",
    "- You may drop candidates that do not fit; return an empty list if none fit.",
    "- Keep the `target` as planned; do not invent new sources or targets.",
    "Each `target` MUST be an English word (Latin letters only).",
    "Respond with strict JSON only, shaped as {\"replacements\":[{\"source\":string,\"target\":string}]}.",
    `Paragraph: ${JSON.stringify({ paragraphId: paragraph.paragraphId, text: paragraph.text })}`,
    `Candidates: ${JSON.stringify(candidates)}`,
  ].join("\n");
}
