import type { ParagraphReplacement } from "../domain/types";

export interface CacheRepository {
  get(key: string): Promise<ParagraphReplacement | null>;
  set(key: string, value: ParagraphReplacement): Promise<void>;
}

export function buildParagraphCacheKey(parts: {
  pageUrl: string;
  paragraphText: string;
  difficulty: string;
  density: string;
  model: string;
}): string {
  return JSON.stringify(parts);
}

export function createMemoryCacheRepository(): CacheRepository {
  const cache: Map<string, ParagraphReplacement> = new Map();

  return {
    async get(key: string): Promise<ParagraphReplacement | null> {
      return cache.get(key) ?? null;
    },
    async set(key: string, value: ParagraphReplacement): Promise<void> {
      cache.set(key, {
        paragraphId: value.paragraphId,
        replacements: value.replacements.map((replacement) => ({ ...replacement })),
      });
    },
  };
}
