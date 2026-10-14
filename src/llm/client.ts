import type { TestConnectionErrorCode } from "../shared/message";

export interface ModelRequest {
  apiKey: string;
  endpoint: string;
  model: string;
  prompt: string;
  signal?: AbortSignal;
}

interface OpenAIChoice {
  message?: {
    content?: string;
  };
}

interface OpenAIResponse {
  choices?: OpenAIChoice[];
}

export interface ConnectionTestResult {
  ok: boolean;
  errorCode?: TestConnectionErrorCode;
  error?: string;
}

/**
 * 归一化 Endpoint：允许用户填 baseurl（如 https://host/v1 或 https://host），
 * 自动补齐 /chat/completions；已是完整路径则原样保留。
 */
export function normalizeEndpointUrl(endpoint: string): string {
  const trimmed: string = endpoint.trim().replace(/\/+$/, "");

  if (trimmed.endsWith("/chat/completions")) {
    return trimmed;
  }

  return `${trimmed}/chat/completions`;
}

export async function requestReplacementModel(request: ModelRequest): Promise<string> {
  const response: Response = await fetch(normalizeEndpointUrl(request.endpoint), {
    method: "POST",
    headers: {
      Authorization: `Bearer ${request.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: request.model,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "user",
          content: request.prompt,
        },
      ],
    }),
    signal: request.signal,
  });

  if (!response.ok) {
    throw new Error(`Model request failed with status ${response.status}`);
  }

  const data: OpenAIResponse = (await response.json()) as OpenAIResponse;
  const content: string | undefined = data.choices?.[0]?.message?.content;

  if (!content) {
    throw new Error("Model response did not include content");
  }

  return content;
}

/** 连接测试的请求超时：避免端点无响应时 UI 停留在「正在连接…」。 */
const CONNECTION_TEST_TIMEOUT_MS: number = 10_000;

export async function testConnection(options: {
  apiEndpoint: string;
  apiKey: string;
  model: string;
}): Promise<ConnectionTestResult> {
  try {
    const response: Response = await fetch(normalizeEndpointUrl(options.apiEndpoint), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${options.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: options.model,
        max_tokens: 8,
        messages: [
          {
            role: "user",
            content: "ping",
          },
        ],
      }),
      signal: AbortSignal.timeout(CONNECTION_TEST_TIMEOUT_MS),
    });

    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        return {
          ok: false,
          errorCode: "invalid-key",
          error: `Model request failed with status ${response.status}`,
        };
      }

      return {
        ok: false,
        errorCode: "unreachable",
        error: `Model request failed with status ${response.status}`,
      };
    }

    return { ok: true };
  } catch (error: unknown) {
    return {
      ok: false,
      errorCode: "unreachable",
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
}
