import { describe, expect, it } from "vitest";

import { createMemoryCacheRepository } from "../../src/background/cache-repository";
import { createReplacementService } from "../../src/background/replacement-service";
import type { ModelRequest } from "../../src/llm/client";
import type { ReplacementRequest } from "../../src/shared/message";

const SETTINGS = {
  apiKey: "test-api-key",
  apiEndpoint: "https://api.longcat.chat/openai/v1/chat/completions",
  model: "gpt-4o-mini",
};

const PARAGRAPH_TEXT = "插件自动识别页面正文文本，调用模型生成替换建议。";

function buildRequest(overrides: Partial<ReplacementRequest> = {}): ReplacementRequest {
  return {
    pageUrl: "https://example.com/article/123",
    model: "gpt-4o-mini",
    paragraphs: [
      {
        paragraphId: "p-001",
        text: PARAGRAPH_TEXT,
      },
    ],
    ...overrides,
  };
}

function planningResponse(): string {
  return JSON.stringify({
    plan: [{ paragraphId: "p-001", source: "识别", target: "identify" }],
  });
}

function confirmationResponse(): string {
  return JSON.stringify({
    replacements: [{ source: "识别", target: "identify" }],
  });
}

describe("createReplacementService: two-phase flow", () => {
  it("plans first, then confirms each paragraph", async () => {
    const prompts: string[] = [];

    const service = createReplacementService({
      cacheRepository: createMemoryCacheRepository(),
      loadSettings: async () => SETTINGS,
      requestModel: async (request: ModelRequest) => {
        prompts.push(request.prompt);

        if (request.prompt.includes("vocabulary planner")) {
          return planningResponse();
        }

        return confirmationResponse();
      },
    });

    const result = await service.getReplacements(buildRequest());

    expect(prompts).toHaveLength(2);
    expect(prompts[0]).toContain("vocabulary planner");
    expect(prompts[1]).toContain("finalizing vocabulary replacements");
    expect(result.paragraphs[0]?.replacements[0]).toEqual({ source: "识别", target: "identify" });
  });

  it("fails the whole request when planning fails", async () => {
    const service = createReplacementService({
      cacheRepository: createMemoryCacheRepository(),
      loadSettings: async () => SETTINGS,
      requestModel: async () => {
        throw new Error("model unreachable");
      },
    });

    await expect(service.getReplacements(buildRequest())).rejects.toThrow("model unreachable");
  });

  it("skips confirmation when the plan is empty", async () => {
    let callCount: number = 0;

    const service = createReplacementService({
      cacheRepository: createMemoryCacheRepository(),
      loadSettings: async () => SETTINGS,
      requestModel: async () => {
        callCount += 1;

        return JSON.stringify({ plan: [] });
      },
    });

    const result = await service.getReplacements(buildRequest());

    expect(callCount).toBe(1);
    expect(result.paragraphs[0]?.replacements).toEqual([]);
  });
});

describe("createReplacementService: plan cache", () => {
  it("reuses the host-level plan and skips both phases on the second request", async () => {
    const prompts: string[] = [];

    const service = createReplacementService({
      cacheRepository: createMemoryCacheRepository(),
      loadSettings: async () => SETTINGS,
      requestModel: async (request: ModelRequest) => {
        prompts.push(request.prompt);

        if (request.prompt.includes("vocabulary planner")) {
          return planningResponse();
        }

        return confirmationResponse();
      },
    });

    await service.getReplacements(buildRequest());
    const second = await service.getReplacements(
      buildRequest({
        // 同主机不同路径，同段落原文仍应全缓存命中
        pageUrl: "https://example.com/another-article",
      }),
    );

    expect(prompts.filter((prompt) => prompt.includes("vocabulary planner"))).toHaveLength(1);
    expect(prompts.filter((prompt) => prompt.includes("finalizing"))).toHaveLength(1);
    expect(second.paragraphs[0]?.replacements[0]).toEqual({ source: "识别", target: "identify" });
  });

  it("plans only for paragraphs missing from the cached plan", async () => {
    const prompts: string[] = [];

    const service = createReplacementService({
      cacheRepository: createMemoryCacheRepository(),
      loadSettings: async () => SETTINGS,
      requestModel: async (request: ModelRequest) => {
        prompts.push(request.prompt);

        if (request.prompt.includes("vocabulary planner")) {
          return JSON.stringify({
            plan: [
              { paragraphId: "p-001", source: "识别", target: "identify" },
              { paragraphId: "p-002", source: "词汇", target: "vocabulary" },
            ],
          });
        }

        return confirmationResponse();
      },
    });

    await service.getReplacements(buildRequest());
    await service.getReplacements(
      buildRequest({
        paragraphs: [
          { paragraphId: "p-001", text: PARAGRAPH_TEXT },
          { paragraphId: "p-002", text: "第二段是新出现的段落文本，需要重新规划词汇。" },
        ],
      }),
    );

    const planningPrompts: string[] = prompts.filter((prompt) => prompt.includes("vocabulary planner"));

    expect(planningPrompts).toHaveLength(2);
    expect(planningPrompts[1]).toContain("p-002");
    expect(planningPrompts[1]).not.toContain("p-001");
  });

  it("does not collide when two different paragraphs are scanned as p-001 separately", async () => {
    const planningTexts: string[] = [];

    const service = createReplacementService({
      cacheRepository: createMemoryCacheRepository(),
      loadSettings: async () => SETTINGS,
      requestModel: async (request: ModelRequest) => {
        if (request.prompt.includes("vocabulary planner")) {
          planningTexts.push(request.prompt);

          return JSON.stringify({
            plan: [{ paragraphId: "p-001", source: "第一段", target: "first" }],
          });
        }

        return JSON.stringify({ replacements: [{ source: "第一段", target: "first" }] });
      },
    });

    await service.getReplacements(
      buildRequest({
        paragraphs: [{ paragraphId: "p-001", text: "段落甲的独特内容。" }],
      }),
    );
    const second = await service.getReplacements(
      buildRequest({
        // 两次单独扫描都被编为 p-001，但原文不同，不得互相命中
        paragraphs: [{ paragraphId: "p-001", text: "段落乙的独特内容。" }],
      }),
    );

    expect(planningTexts).toHaveLength(2);
    expect(second.paragraphs[0]?.replacements).toEqual([]);
  });
});

describe("createReplacementService: reshow", () => {
  it("returns cached results without any model call and empty for cache misses", async () => {
    let callCount: number = 0;

    const service = createReplacementService({
      cacheRepository: createMemoryCacheRepository(),
      loadSettings: async () => SETTINGS,
      requestModel: async (request: ModelRequest) => {
        callCount += 1;

        if (request.prompt.includes("vocabulary planner")) {
          return planningResponse();
        }

        return confirmationResponse();
      },
    });

    await service.getReplacements(buildRequest());

    const reshow = await service.getReplacements(
      buildRequest({
        source: "reshow",
        paragraphs: [
          { paragraphId: "p-001", text: PARAGRAPH_TEXT },
          { paragraphId: "p-002", text: "未命中缓存的另一段原文。" },
        ],
      }),
    );

    expect(callCount).toBe(2);
    expect(reshow.paragraphs[0]?.replacements).toEqual([{ source: "识别", target: "identify" }]);
    expect(reshow.paragraphs[1]?.replacements).toEqual([]);
  });

  it("makes zero model calls when the cache was never populated", async () => {
    let callCount: number = 0;

    const service = createReplacementService({
      cacheRepository: createMemoryCacheRepository(),
      loadSettings: async () => SETTINGS,
      requestModel: async () => {
        callCount += 1;

        throw new Error("should not be called");
      },
    });

    const reshow = await service.getReplacements(
      buildRequest({
        source: "reshow",
        paragraphs: [{ paragraphId: "p-001", text: "从未请求过的段落。" }],
      }),
    );

    expect(callCount).toBe(0);
    expect(reshow.paragraphs[0]?.replacements).toEqual([]);
  });
});

describe("createReplacementService: parallelism", () => {
  const baseRequest: ReplacementRequest = buildRequest({
    paragraphs: [1, 2, 3, 4, 5, 6].map((index: number) => ({
      paragraphId: `p-00${index}`,
      text: `这是第${index}个段落的测试文本。`,
    })),
  });

  function buildServiceWithSlowModel() {
    let inFlight: number = 0;
    let maxInFlight: number = 0;

    const service = createReplacementService({
      cacheRepository: createMemoryCacheRepository(),
      loadSettings: async () => SETTINGS,
      requestModel: async (request: ModelRequest) => {
        if (request.prompt.includes("vocabulary planner")) {
          return JSON.stringify({
            plan: baseRequest.paragraphs.map((paragraph) => ({
              paragraphId: paragraph.paragraphId,
              source: "测试",
              target: "test",
            })),
          });
        }

        inFlight += 1;
        maxInFlight = Math.max(maxInFlight, inFlight);
        await new Promise((resolve) => setTimeout(resolve, 50));
        inFlight -= 1;

        return JSON.stringify({ replacements: [] });
      },
    });

    return { service, maxInFlightRef: () => maxInFlight };
  }

  it("confirms paragraphs in parallel with a concurrency cap", async () => {
    const { service, maxInFlightRef } = buildServiceWithSlowModel();

    const result = await service.getReplacements(baseRequest);

    expect(result.paragraphs).toHaveLength(6);
    expect(maxInFlightRef()).toBeGreaterThan(1);
    expect(maxInFlightRef()).toBeLessThanOrEqual(6);
  });

  it("returns results in input order regardless of completion order", async () => {
    let callIndex: number = 0;
    const service = createReplacementService({
      cacheRepository: createMemoryCacheRepository(),
      loadSettings: async () => SETTINGS,
      requestModel: async (request: ModelRequest) => {
        if (request.prompt.includes("vocabulary planner")) {
          return JSON.stringify({
            plan: baseRequest.paragraphs.map((paragraph) => ({
              paragraphId: paragraph.paragraphId,
              source: "测试",
              target: "test",
            })),
          });
        }

        // 越早发起的越慢，制造乱序完成
        const delay: number = 60 - callIndex * 10;
        callIndex += 1;

        await new Promise((resolve) => setTimeout(resolve, delay));

        return JSON.stringify({ replacements: [] });
      },
    });

    const result = await service.getReplacements(baseRequest);

    expect(result.paragraphs.map((p) => p.paragraphId)).toEqual([
      "p-001",
      "p-002",
      "p-003",
      "p-004",
      "p-005",
      "p-006",
    ]);
  });
});
