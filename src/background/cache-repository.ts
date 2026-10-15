import type { PlannedParagraphEntry, PlannedWord, VocabularyPlan } from "../llm/parser";

export interface CacheRepository {
  get(key: string): Promise<VocabularyPlan | null>;
  set(key: string, value: VocabularyPlan): Promise<void>;
}

/** 站点级词汇映射缓存键：页面主机 + 模型。 */
export function buildVocabularyPlanCacheKey(parts: { pageHost: string; model: string }): string {
  return JSON.stringify({ pageHost: parts.pageHost, model: parts.model });
}

function clonePlan(plan: VocabularyPlan): VocabularyPlan {
  return {
    mapping: new Map(plan.mapping),
    byParagraph: new Map(
      [...plan.byParagraph.entries()].map(([text, entry]) => [
        text,
        {
          planned: entry.planned.map((word: PlannedWord) => ({ ...word })),
          confirmed: entry.confirmed?.map((item) => ({ ...item })) ?? null,
        } satisfies PlannedParagraphEntry,
      ]),
    ),
  };
}

export function createMemoryCacheRepository(): CacheRepository {
  const cache: Map<string, VocabularyPlan> = new Map();

  return {
    async get(key: string): Promise<VocabularyPlan | null> {
      const cachedPlan: VocabularyPlan | undefined = cache.get(key);

      return cachedPlan ? clonePlan(cachedPlan) : null;
    },
    async set(key: string, value: VocabularyPlan): Promise<void> {
      cache.set(key, clonePlan(value));
    },
  };
}
