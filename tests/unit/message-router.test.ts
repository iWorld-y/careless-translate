// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { registerMessageRouter } from "../../src/background/message-router";
import { createTestConnectionMessage, TEST_CONNECTION_MESSAGE } from "../../src/shared/message";

type MessageListener = (message: unknown, sender: unknown, sendResponse: (response: unknown) => void) => boolean;

const listeners: MessageListener[] = [];

beforeEach(() => {
  listeners.length = 0;
  (globalThis as Record<string, unknown>).chrome = {
    runtime: {
      onMessage: {
        addListener: (listener: MessageListener) => {
          listeners.push(listener);
        },
      },
    },
  };
});

afterEach(() => {
  delete (globalThis as Record<string, unknown>).chrome;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("message router: test connection", () => {
  it("registers a handler and routes test connection messages", async () => {
    const fetchMock = vi.fn(async () => ({ ok: true, status: 200 }) as Response);
    vi.stubGlobal("fetch", fetchMock);

    registerMessageRouter();

    expect(listeners).toHaveLength(1);

    const responses: unknown[] = [];
    const keepOpen = listeners[0](
      createTestConnectionMessage({
        apiEndpoint: "https://api.openai.com/v1/chat/completions",
        apiKey: "sk-test",
        model: "gpt-4o-mini",
      }),
      undefined,
      (response: unknown) => {
        responses.push(response);
      },
    );

    expect(keepOpen).toBe(true);

    await vi.waitFor(() => {
      expect(responses).toHaveLength(1);
    });

    expect(responses[0]).toEqual({ ok: true });
  });

  it("returns unreachable result when the endpoint fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: false, status: 500 }) as Response),
    );

    registerMessageRouter();

    const responses: unknown[] = [];
    listeners[0](
      createTestConnectionMessage({
        apiEndpoint: "https://not-allowed.example.com",
        apiKey: "sk-test",
        model: "gpt-4o-mini",
      }),
      undefined,
      (response: unknown) => {
        responses.push(response);
      },
    );

    await vi.waitFor(() => {
      expect(responses).toHaveLength(1);
    });

    expect(responses[0]).toMatchObject({ ok: false, errorCode: "unreachable" });
  });

  it("ignores messages of unknown types", () => {
    registerMessageRouter();

    const keepOpen = listeners[0]({ type: "unknown" }, undefined, () => {});

    expect(keepOpen).toBe(false);
    expect(TEST_CONNECTION_MESSAGE).toContain("test-connection");
  });
});
