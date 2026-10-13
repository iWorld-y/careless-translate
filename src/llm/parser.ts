import type { ParagraphInput, ParagraphReplacement, ReplacementItem } from "../domain/types";
import type { ReplacementResponse } from "../shared/message";

interface ParsedParagraphResponse {
  paragraphId?: string;
  replacements?: unknown;
}

interface ParsedResponseEnvelope {
  paragraphs?: ParsedParagraphResponse[];
}

function normalizeRawValue(rawValue: string | unknown): unknown {
  if (typeof rawValue !== "string") {
    return rawValue;
  }

  try {
    return JSON.parse(rawValue);
  } catch {
    return [];
  }
}

function isValidReplacementItem(item: unknown, paragraphText: string): item is ReplacementItem {
  if (!item || typeof item !== "object") {
    return false;
  }

  const candidate: Partial<ReplacementItem> = item as Partial<ReplacementItem>;

  if (typeof candidate.source !== "string" || typeof candidate.target !== "string") {
    return false;
  }

  const source: string = candidate.source.trim();
  const target: string = candidate.target.trim();

  if (!source || !target) {
    return false;
  }

  if (!paragraphText.includes(source)) {
    return false;
  }

  if (target.split(/\s+/).length > 4) {
    return false;
  }

  // target 必须是英文词汇（拉丁字母与常见连字符/空格），防止模型用中文词替换中文词。
  if (!/^[A-Za-z][A-Za-z'’\- ]*$/.test(target)) {
    return false;
  }

  return true;
}

function sanitizeParsedReplacements(
  rawValue: unknown,
  paragraphText: string,
): ReplacementItem[] {
  const parsedValue: unknown = normalizeRawValue(rawValue);
  const candidateItems: unknown[] = Array.isArray(parsedValue)
    ? parsedValue
    : Array.isArray((parsedValue as ParsedParagraphResponse)?.replacements)
      ? ((parsedValue as ParsedParagraphResponse).replacements as unknown[])
      : [];

  const dedupedItems: Map<string, ReplacementItem> = new Map();

  for (const item of candidateItems) {
    if (!isValidReplacementItem(item, paragraphText)) {
      continue;
    }

    const normalizedItem: ReplacementItem = {
      source: item.source.trim(),
      target: item.target.trim(),
      level: item.level,
    };

    dedupedItems.set(`${normalizedItem.source}:${normalizedItem.target}`, normalizedItem);
  }

  return [...dedupedItems.values()].sort((left: ReplacementItem, right: ReplacementItem) => {
    return right.source.length - left.source.length;
  });
}

export function sanitizeReplacements(
  rawValue: string | unknown,
  paragraphText: string,
): ReplacementItem[] {
  return sanitizeParsedReplacements(rawValue, paragraphText);
}

export function parseReplacementResponse(
  rawResponse: string,
  paragraphs: ParagraphInput[],
): ReplacementResponse {
  const parsedEnvelope: ParsedResponseEnvelope = normalizeRawValue(rawResponse) as ParsedResponseEnvelope;
  const responseParagraphs: ParsedParagraphResponse[] = Array.isArray(parsedEnvelope.paragraphs)
    ? parsedEnvelope.paragraphs
    : [];
  const paragraphById: Map<string, ParsedParagraphResponse> = new Map(
    responseParagraphs
      .filter((paragraph: ParsedParagraphResponse) => typeof paragraph.paragraphId === "string")
      .map((paragraph: ParsedParagraphResponse) => [paragraph.paragraphId as string, paragraph]),
  );

  const sanitizedParagraphs: ParagraphReplacement[] = paragraphs.map((paragraph: ParagraphInput) => {
    const responseParagraph: ParsedParagraphResponse | undefined = paragraphById.get(paragraph.paragraphId);

    return {
      paragraphId: paragraph.paragraphId,
      replacements: sanitizeParsedReplacements(responseParagraph?.replacements ?? [], paragraph.text),
    };
  });

  return {
    paragraphs: sanitizedParagraphs,
  };
}
