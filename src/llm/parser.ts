import type { ParagraphInput, ParagraphReplacement, ReplacementItem } from "../domain/types";
import type { ReplacementResponse } from "../shared/message";

/** 单段规划条目：键为段落原文（缓存寻址用），planned 是阶段一选词，confirmed 是阶段二确认结果。 */
export interface PlannedParagraphEntry {
  planned: PlannedWord[];
  confirmed: ReplacementItem[] | null;
}

/** 英文虚词黑名单：这类 target 无学习价值且破坏阅读，清洗时直接丢弃。 */
const FUNCTION_WORD_TARGETS: ReadonlySet<string> = new Set([
  "the",
  "a",
  "an",
  "is",
  "are",
  "was",
  "were",
  "be",
  "been",
  "am",
  "of",
  "to",
  "in",
  "on",
  "at",
  "by",
  "for",
  "with",
  "from",
  "and",
  "or",
  "but",
  "so",
  "if",
  "as",
  "it",
  "its",
  "this",
  "that",
  "these",
  "those",
  "he",
  "she",
  "they",
  "we",
  "you",
  "i",
  "his",
  "her",
  "their",
  "our",
  "my",
  "your",
  "do",
  "does",
  "did",
  "have",
  "has",
  "had",
  "will",
  "would",
  "can",
  "could",
  "should",
  "shall",
  "may",
  "might",
  "must",
  "not",
  "no",
]);

interface ParsedParagraphResponse {
  paragraphId?: string;
  replacements?: unknown;
}

interface ParsedPlanEntry {
  paragraphId?: string;
  source?: unknown;
  target?: unknown;
}

interface ParsedResponseEnvelope {
  paragraphs?: ParsedParagraphResponse[];
  plan?: unknown;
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

function isFunctionWordTarget(target: string): boolean {
  return FUNCTION_WORD_TARGETS.has(target.toLowerCase());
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
    };

    if (isFunctionWordTarget(normalizedItem.target)) {
      continue;
    }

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

export interface PlannedWord {
  source: string;
  target: string;
}

export interface VocabularyPlan {
  /** 中文词 → 英文词的映射；同一中文词只保留第一个出现的映射。 */
  mapping: Map<string, string>;
  /** 按段落原文寻址的规划条目，保持规划顺序（顺序即优先级）。 */
  byParagraph: Map<string, PlannedParagraphEntry>;
}

export function parseVocabularyPlan(rawValue: string | unknown): VocabularyPlan {
  const parsedValue: unknown = normalizeRawValue(rawValue);
  const candidateEntries: unknown[] = Array.isArray(parsedValue)
    ? parsedValue
    : Array.isArray((parsedValue as ParsedResponseEnvelope)?.plan)
      ? ((parsedValue as ParsedResponseEnvelope).plan as unknown[])
      : [];

  const mapping: Map<string, string> = new Map();
  const byParagraph: Map<string, PlannedParagraphEntry> = new Map();

  for (const entry of candidateEntries) {
    if (!entry || typeof entry !== "object") {
      continue;
    }

    const candidate: ParsedPlanEntry = entry as ParsedPlanEntry;

    if (typeof candidate.source !== "string" || typeof candidate.target !== "string") {
      continue;
    }

    const source: string = candidate.source.trim();
    const target: string = candidate.target.trim();

    if (!source || !target || !/^[A-Za-z][A-Za-z'’\- ]*$/.test(target)) {
      continue;
    }

    if (isFunctionWordTarget(target)) {
      continue;
    }

    // 映射一致性：同一中文词只保留首个映射，后续冲突忽略。
    if (!mapping.has(source)) {
      mapping.set(source, target);
    }

    if (typeof candidate.paragraphId === "string" && candidate.paragraphId) {
      const entry: PlannedParagraphEntry = byParagraph.get(candidate.paragraphId) ?? {
        planned: [],
        confirmed: null,
      };

      entry.planned.push({ source, target: mapping.get(source)! });
      byParagraph.set(candidate.paragraphId, entry);
    }
  }

  return { mapping, byParagraph };
}

/** 密度档位：每段替换数量硬上限；当前固定使用中档。 */
export const MAX_REPLACEMENTS_PER_PARAGRAPH: Record<"low" | "medium" | "high", number> = {
  low: 1,
  medium: 3,
  high: 5,
};

export const ACTIVE_DENSITY: keyof typeof MAX_REPLACEMENTS_PER_PARAGRAPH = "medium";

/** 按汉字数近似估算段落词数（中文平均词长约 1.6 字）。 */
function estimateWordCount(paragraphText: string): number {
  const cjkCharCount: number = (paragraphText.match(/[\u4E00-\u9FFF\u3400-\u4DBF\uF900-\uFAFF]/g) ?? []).length;

  return Math.max(1, Math.round(cjkCharCount / 1.6));
}

/** 计算单个段落的替换上限：档位上限与“词数一半向上取整”取较小值。 */
export function getParagraphReplacementLimit(paragraphText: string): number {
  const halfWordCount: number = Math.ceil(estimateWordCount(paragraphText) / 2);

  return Math.min(MAX_REPLACEMENTS_PER_PARAGRAPH[ACTIVE_DENSITY], halfWordCount);
}

/** 按条目顺序截断到段落上限（顺序即规划优先级）。 */
export function truncateReplacements(replacements: ReplacementItem[], paragraphText: string): ReplacementItem[] {
  const limit: number = getParagraphReplacementLimit(paragraphText);

  return replacements.slice(0, limit);
}

export function parseConfirmationResponse(
  rawResponse: string,
  paragraph: ParagraphInput,
): ReplacementItem[] {
  const replacements: ReplacementItem[] = sanitizeParsedReplacements(rawResponse, paragraph.text);

  return truncateReplacements(replacements, paragraph.text);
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
