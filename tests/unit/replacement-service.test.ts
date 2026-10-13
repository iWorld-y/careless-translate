import { describe, expect, it } from "vitest";

import { createMemoryCacheRepository } from "../../src/background/cache-repository";
import { createReplacementService } from "../../src/background/replacement-service";
import type { ModelRequest } from "../../src/llm/client";
import type { ReplacementRequest } from "../../src/shared/message";

describe("createReplacementService", () => {
  it("reuses cached paragraph replacements", async () => {
    let callCount: number = 0;
    const requests: ModelRequest[] = [];

    const service = createReplacementService({
      cacheRepository: createMemoryCacheRepository(),
      loadSettings: async () => ({
        apiKey: "test-api-key",
        apiEndpoint: "https://api.longcat.chat/openai/v1/chat/completions",
        model: "gpt-4o-mini",
      }),
      requestModel: async (request: ModelRequest) => {
        callCount += 1;
        requests.push(request);

        return JSON.stringify({
          paragraphs: [
            {
              paragraphId: "p-001",
              replacements: [
                {
                  source: "识别",
                  target: "identify",
                  level: "intermediate",
                },
              ],
            },
          ],
        });
      },
    });

    const request: ReplacementRequest = {
      pageUrl: "https://example.com/article/123",
      difficulty: "intermediate",
      density: "medium",
      model: "gpt-4o-mini",
      paragraphs: [
        {
          paragraphId: "p-001",
          text: "插件自动识别页面正文文本，调用模型生成替换建议。",
        },
      ],
    };

    const firstResult = await service.getReplacements(request);
    const secondResult = await service.getReplacements(request);

    expect(callCount).toBe(1);
    expect(requests[0]?.apiKey).toBe("test-api-key");
    expect(requests[0]?.endpoint).toBe(
      "https://api.longcat.chat/openai/v1/chat/completions",
    );
    expect(requests[0]?.model).toBe("gpt-4o-mini");
    expect(firstResult.paragraphs[0]?.replacements[0]?.target).toBe("identify");
    expect(secondResult.paragraphs[0]?.replacements[0]?.target).toBe("identify");
  });
});

describe("createReplacementService: parallelism", () => {
  const baseRequest: ReplacementRequest = {
    pageUrl: "https://example.com/article/123",
    difficulty: "intermediate",
    density: "medium",
    model: "gpt-4o-mini",
    paragraphs: [1, 2, 3, 4, 5, 6].map((index: number) => ({
      paragraphId: `p-00${index}`,
      text: `这是第${index}个段落的测试文本。`,
    })),
  };

  function buildServiceWithSlowModel() {
    let inFlight: number = 0;
    let maxInFlight: number = 0;
    const callOrder: string[] = [];

    const service = createReplacementService({
      cacheRepository: createMemoryCacheRepository(),
      loadSettings: async () => ({
        apiKey: "test-api-key",
        apiEndpoint: "https://api.longcat.chat/openai/v1/chat/completions",
        model: "gpt-4o-mini",
      }),
      requestModel: async (request: ModelRequest) => {
        inFlight += 1;
        maxInFlight = Math.max(maxInFlight, inFlight);
        await new Promise((resolve) => setTimeout(resolve, 50));
        const paragraph = request.prompt.match(/"text":"([^"]+)"/)?.[1] ?? "";
        callOrder.push(paragraph);
        inFlight -= 1;

        return JSON.stringify({
          paragraphs: [{ paragraphId: "p-000", replacements: [] }],
        });
      },
    });

    return { service, maxInFlightRef: () => maxInFlight };
  }

  it("requests paragraphs in parallel with a concurrency cap", async () => {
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
      loadSettings: async () => ({
        apiKey: "k",
        apiEndpoint: "https://api.longcat.chat/openai/v1/chat/completions",
        model: "gpt-4o-mini",
      }),
      requestModel: async () => {
        // 越早发起的越慢，制造乱序完成
        const delay: number = 60 - callIndex * 10;
        callIndex += 1;

        await new Promise((resolve) => setTimeout(resolve, delay));

        return JSON.stringify({ paragraphs: [{ paragraphId: "p-000", replacements: [] }] });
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
