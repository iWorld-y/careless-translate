import { afterEach, describe, expect, it, vi } from "vitest";

import { normalizeEndpointUrl, requestReplacementModel, testConnection } from "../../src/llm/client";

function mockFetchOnce(response: Partial<Response>): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn(async () => response as Response);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("testConnection", () => {
  it("returns ok when the endpoint answers 200", async () => {
    mockFetchOnce({ ok: true, status: 200 });

    const result = await testConnection({
      apiEndpoint: "https://api.openai.com/v1/chat/completions",
      apiKey: "sk-test",
      model: "gpt-4o-mini",
    });

    expect(result).toEqual({ ok: true });
  });

  it("maps 401 and 403 to invalid-key", async () => {
    mockFetchOnce({ ok: false, status: 401 });

    const result = await testConnection({
      apiEndpoint: "https://api.openai.com/v1/chat/completions",
      apiKey: "sk-bad",
      model: "gpt-4o-mini",
    });

    expect(result.ok).toBe(false);
    expect(result.errorCode).toBe("invalid-key");
  });

  it("maps other HTTP failures to unreachable", async () => {
    mockFetchOnce({ ok: false, status: 500 });

    const result = await testConnection({
      apiEndpoint: "https://api.openai.com/v1/chat/completions",
      apiKey: "sk-test",
      model: "gpt-4o-mini",
    });

    expect(result.ok).toBe(false);
    expect(result.errorCode).toBe("unreachable");
  });

  it("maps network failures to unreachable", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );

    const result = await testConnection({
      apiEndpoint: "https://not-allowed.example.com/v1/chat/completions",
      apiKey: "sk-test",
      model: "gpt-4o-mini",
    });

    expect(result.ok).toBe(false);
    expect(result.errorCode).toBe("unreachable");
    expect(result.error).toContain("Failed to fetch");
  });

  it("sends a minimal completion payload", async () => {
    const fetchMock = mockFetchOnce({ ok: true, status: 200 });

    await testConnection({
      apiEndpoint: "https://api.openai.com/v1/chat/completions",
      apiKey: "sk-test",
      model: "gpt-4o-mini",
    });

    const requestBody = JSON.parse((fetchMock.mock.calls[0]?.[1] as RequestInit).body as string);

    expect(requestBody.max_tokens).toBe(8);
    expect(requestBody.messages).toHaveLength(1);
  });
});

describe("normalizeEndpointUrl", () => {
  it("appends /chat/completions to baseurl inputs", () => {
    expect(normalizeEndpointUrl("http://127.0.0.1:3425/v1")).toBe(
      "http://127.0.0.1:3425/v1/chat/completions",
    );
    expect(normalizeEndpointUrl("https://api.openai.com")).toBe(
      "https://api.openai.com/chat/completions",
    );
  });

  it("keeps complete chat/completions URLs untouched", () => {
    expect(normalizeEndpointUrl("https://api.openai.com/v1/chat/completions/")).toBe(
      "https://api.openai.com/v1/chat/completions",
    );
    expect(normalizeEndpointUrl("http://127.0.0.1:3425/v1/chat/completions")).toBe(
      "http://127.0.0.1:3425/v1/chat/completions",
    );
  });
});

describe("requestReplacementModel", () => {
  it("throws with status on non-2xx responses", async () => {
    mockFetchOnce({ ok: false, status: 429 });

    await expect(
      requestReplacementModel({
        apiKey: "sk-test",
        endpoint: "https://api.openai.com/v1/chat/completions",
        model: "gpt-4o-mini",
        prompt: "test",
      }),
    ).rejects.toThrow("status 429");
  });
});
