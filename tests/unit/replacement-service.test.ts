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
