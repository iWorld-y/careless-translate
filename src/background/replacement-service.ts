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

  return {
    async getReplacements(request: ReplacementRequest): Promise<ReplacementResponse> {
      const results: ParagraphReplacement[] = [];
      const settings = await loadReplacementSettings();

      for (const paragraph of request.paragraphs) {
        const cacheKey: string = buildParagraphCacheKey({
          pageUrl: request.pageUrl,
          paragraphText: paragraph.text,
          difficulty: request.difficulty,
          density: request.density,
          model: request.model,
        });
        const cachedResult: ParagraphReplacement | null = await cacheRepository.get(cacheKey);

        if (cachedResult) {
          results.push(cachedResult);
          continue;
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
        results.push(paragraphResult);
      }

      return {
        paragraphs: results,
      };
    },
  };
}
