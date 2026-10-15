import type { ParagraphInput, ParagraphReplacement, ReplacementItem } from "../domain/types";
import { buildConfirmationPrompt, buildPlanningPrompt } from "../llm/prompt";
import {
  parseConfirmationResponse,
  parseVocabularyPlan,
  type PlannedParagraphEntry,
  type PlannedWord,
  type VocabularyPlan,
} from "../llm/parser";
import { requestReplacementModel, type ModelRequest } from "../llm/client";
import { loadSettings } from "../config/storage";
import type { ReplacementRequest, ReplacementResponse } from "../shared/message";
import type { CacheRepository } from "./cache-repository";
import { buildVocabularyPlanCacheKey, createMemoryCacheRepository } from "./cache-repository";

interface ReplacementServiceOptions {
  cacheRepository?: CacheRepository;
  loadSettings?: () => Promise<{ apiKey: string; apiEndpoint: string; model: string }>;
  requestModel?: (request: ModelRequest) => Promise<string>;
}

export interface ReplacementService {
  getReplacements(request: ReplacementRequest): Promise<ReplacementResponse>;
}

/** 同时在飞的模型请求数上限：防止一次大页面把服务商打挂或触发限流。 */
const MAX_PARALLEL_MODEL_REQUESTS: number = 6;

/** 规划输入限制：每段最多送入的字符数与最多参与规划的段落数，防止长页面 token 超限。 */
const MAX_PLANNING_PARAGRAPH_CHARS: number = 300;
const MAX_PLANNING_PARAGRAPHS: number = 60;

function extractPageHost(pageUrl: string): string {
  try {
    return new URL(pageUrl).hostname;
  } catch {
    return pageUrl;
  }
}

function serializePlanningParagraphs(paragraphs: ParagraphInput[]): ParagraphInput[] {
  return paragraphs.slice(0, MAX_PLANNING_PARAGRAPHS).map((paragraph: ParagraphInput) => ({
    paragraphId: paragraph.paragraphId,
    text: paragraph.text.slice(0, MAX_PLANNING_PARAGRAPH_CHARS),
  }));
}

export function createReplacementService(
  options: ReplacementServiceOptions = {},
): ReplacementService {
  const cacheRepository: CacheRepository = options.cacheRepository ?? createMemoryCacheRepository();
  const loadReplacementSettings =
    options.loadSettings ??
    (async (): Promise<{ apiKey: string; apiEndpoint: string; model: string }> => {
      const settings = await loadSettings();

      return {
        apiKey: settings.apiKey,
        apiEndpoint: settings.apiEndpoint,
        model: settings.model,
      };
    });
  const requestModel =
    options.requestModel ??
    (async (request: ModelRequest): Promise<string> => requestReplacementModel(request));

  /** 阶段一：加载（或新建）站点级词汇映射。缓存条目按段落原文寻址。 */
  async function resolveVocabularyPlan(
    request: ReplacementRequest,
    paragraphs: ParagraphInput[],
    settings: { apiKey: string; apiEndpoint: string; model: string },
  ): Promise<VocabularyPlan> {
    const cacheKey: string = buildVocabularyPlanCacheKey({
      pageHost: extractPageHost(request.pageUrl),
      model: settings.model || request.model,
    });
    const cachedPlan: VocabularyPlan | null = await cacheRepository.get(cacheKey);
    const plan: VocabularyPlan = cachedPlan ?? { mapping: new Map(), byParagraph: new Map() };

    const missingParagraphs: ParagraphInput[] = paragraphs.filter((paragraph: ParagraphInput) => {
      const cachedEntry: PlannedParagraphEntry | undefined = plan.byParagraph.get(paragraph.text);

      return !cachedEntry?.planned.length;
    });

    if (missingParagraphs.length === 0) {
      return plan;
    }

    const rawPlanResponse: string = await requestModel({
      apiKey: settings.apiKey,
      endpoint: settings.apiEndpoint,
      model: settings.model || request.model,
      prompt: buildPlanningPrompt(serializePlanningParagraphs(missingParagraphs)),
    });
    const parsedPlan: VocabularyPlan = parseVocabularyPlan(rawPlanResponse);

    for (const [source, target] of parsedPlan.mapping) {
      if (!plan.mapping.has(source)) {
        plan.mapping.set(source, target);
      }
    }

    for (const [paragraphId, parsedEntry] of parsedPlan.byParagraph) {
      // 规划响应用段落 ID 标识段落，缓存用段落原文寻址：先把 ID 映射回原文再落缓存。
      const matchedParagraph: ParagraphInput | undefined = missingParagraphs.find(
        (paragraph: ParagraphInput) => paragraph.paragraphId === paragraphId,
      );

      if (matchedParagraph && !plan.byParagraph.get(matchedParagraph.text)?.planned.length) {
        plan.byParagraph.set(matchedParagraph.text, {
          planned: parsedEntry.planned,
          confirmed: null,
        });
      }
    }

    await cacheRepository.set(cacheKey, plan);

    return plan;
  }

  async function confirmParagraph(
    paragraph: ParagraphInput,
    candidates: PlannedWord[],
    settings: { apiKey: string; apiEndpoint: string; model: string },
    requestModelName: string,
  ): Promise<ParagraphReplacement> {
    if (candidates.length === 0) {
      return { paragraphId: paragraph.paragraphId, replacements: [] };
    }

    const rawResponse: string = await requestModel({
      apiKey: settings.apiKey,
      endpoint: settings.apiEndpoint,
      model: settings.model || requestModelName,
      prompt: buildConfirmationPrompt(
        paragraph,
        candidates.map((word: PlannedWord): ReplacementItem => ({ source: word.source, target: word.target })),
      ),
    });
    const replacements: ReplacementItem[] = parseConfirmationResponse(rawResponse, paragraph);

    return {
      paragraphId: paragraph.paragraphId,
      replacements,
    };
  }

  return {
    async getReplacements(request: ReplacementRequest): Promise<ReplacementResponse> {
      const settings = await loadReplacementSettings();
      const isReshow: boolean = request.source === "reshow";

      if (isReshow) {
        // 重显请求只回缓存：命中段返回确认结果，未命中段返回空替换列表，不发起任何模型调用。
        const cacheKey: string = buildVocabularyPlanCacheKey({
          pageHost: extractPageHost(request.pageUrl),
          model: settings.model || request.model,
        });
        const cachedPlan: VocabularyPlan | null = await cacheRepository.get(cacheKey);

        return {
          paragraphs: request.paragraphs.map((paragraph: ParagraphInput) => ({
            paragraphId: paragraph.paragraphId,
            replacements: cachedPlan?.byParagraph.get(paragraph.text)?.confirmed ?? [],
          })),
        };
      }

      const plan: VocabularyPlan = await resolveVocabularyPlan(request, request.paragraphs, settings);
      const cacheKey: string = buildVocabularyPlanCacheKey({
        pageHost: extractPageHost(request.pageUrl),
        model: settings.model || request.model,
      });

      // 已有确认结果的段落直接用缓存，仅对未确认段落进入并发确认。
      const cachedReplacements: Array<ParagraphReplacement | null> = request.paragraphs.map(
        (paragraph: ParagraphInput): ParagraphReplacement | null => {
          const entry: PlannedParagraphEntry | undefined = plan.byParagraph.get(paragraph.text);

          if (!entry?.confirmed) {
            return null;
          }

          return { paragraphId: paragraph.paragraphId, replacements: entry.confirmed };
        },
      );
      const pendingIndexes: number[] = cachedReplacements
        .map((result: ParagraphReplacement | null, index: number) => (result === null ? index : -1))
        .filter((index: number) => index >= 0);

      // 阶段二：并发确认，但保持输入顺序回填结果，响应与段落一一对应。
      let nextIndex: number = 0;

      async function worker(): Promise<void> {
        while (nextIndex < pendingIndexes.length) {
          const index: number = pendingIndexes[nextIndex]!;
          nextIndex += 1;
          const paragraph: ParagraphInput = request.paragraphs[index]!;
          const result: ParagraphReplacement = await confirmParagraph(
            paragraph,
            plan.byParagraph.get(paragraph.text)?.planned ?? [],
            settings,
            request.model,
          );
          const entry: PlannedParagraphEntry | undefined = plan.byParagraph.get(paragraph.text);

          if (entry) {
            entry.confirmed = result.replacements;
          } else {
            plan.byParagraph.set(paragraph.text, { planned: [], confirmed: result.replacements });
          }

          cachedReplacements[index] = result;

          await cacheRepository.set(cacheKey, plan);
        }
      }

      const workerCount: number = Math.min(MAX_PARALLEL_MODEL_REQUESTS, pendingIndexes.length);

      if (workerCount > 0) {
        await Promise.all(Array.from({ length: workerCount }, () => worker()));
      }

      return {
        paragraphs: cachedReplacements as ParagraphReplacement[],
      };
    },
  };
}
