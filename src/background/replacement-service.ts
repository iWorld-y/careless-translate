import type { ParagraphInput, ParagraphReplacement } from "../domain/types";
import { buildReplacementPrompt } from "../llm/prompt";
import { parseReplacementResponse } from "../llm/parser";
import { requestReplacementModel, type ModelRequest } from "../llm/client";
import { loadSettings } from "../config/storage";
import type { ReplacementRequest, ReplacementResponse } from "../shared/message";
import type { CacheRepository } from "./cache-repository";
import { buildParagraphCacheKey, createMemoryCacheRepository } from "./cache-repository";

interface ReplacementServiceOptions {
  cacheRepository?: CacheRepository;
  loadSettings?: () => Promise<{ apiKey: string; apiEndpoint: string; model: string }>;
  requestModel?: (request: ModelRequest) => Promise<string>;
}

export interface ReplacementService {
  getReplacements(request: ReplacementRequest): Promise<ReplacementResponse>;
}

function buildSingleParagraphRequest(
  request: ReplacementRequest,
  paragraph: ParagraphInput,
): ReplacementRequest {
  return {
    ...request,
    paragraphs: [paragraph],
  };
}

/** 同时在飞的模型请求数上限：防止一次大页面把服务商打挂或触发限流。 */
const MAX_PARALLEL_MODEL_REQUESTS: number = 6;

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

  async function resolveParagraph(
    request: ReplacementRequest,
    paragraph: ParagraphInput,
    settings: { apiKey: string; apiEndpoint: string; model: string },
  ): Promise<ParagraphReplacement> {
    const cacheKey: string = buildParagraphCacheKey({
      pageUrl: request.pageUrl,
      paragraphText: paragraph.text,
      difficulty: request.difficulty,
      density: request.density,
      model: request.model,
    });
    const cachedResult: ParagraphReplacement | null = await cacheRepository.get(cacheKey);

    if (cachedResult) {
      return cachedResult;
    }

    const rawResponse: string = await requestModel({
      apiKey: settings.apiKey,
      endpoint: settings.apiEndpoint,
      model: settings.model || request.model,
      prompt: buildReplacementPrompt(buildSingleParagraphRequest(request, paragraph)),
    });
    const parsedResponse: ReplacementResponse = parseReplacementResponse(rawResponse, [paragraph]);
    const paragraphResult: ParagraphReplacement = parsedResponse.paragraphs[0] ?? {
      paragraphId: paragraph.paragraphId,
      replacements: [],
    };

    await cacheRepository.set(cacheKey, paragraphResult);

    return paragraphResult;
  }

  return {
    async getReplacements(request: ReplacementRequest): Promise<ReplacementResponse> {
      const settings = await loadReplacementSettings();

      // 并发跑模型请求，但保持输入顺序回填结果，响应与段落一一对应。
      const results: Array<ParagraphReplacement | null> = new Array(request.paragraphs.length).fill(null);
      let nextIndex: number = 0;

      async function worker(): Promise<void> {
        while (nextIndex < request.paragraphs.length) {
          const index: number = nextIndex;
          nextIndex += 1;
          results[index] = await resolveParagraph(request, request.paragraphs[index]!, settings);
        }
      }

      const workerCount: number = Math.min(MAX_PARALLEL_MODEL_REQUESTS, request.paragraphs.length);
      await Promise.all(Array.from({ length: workerCount }, () => worker()));

      return {
        paragraphs: results as ParagraphReplacement[],
      };
    },
  };
}
