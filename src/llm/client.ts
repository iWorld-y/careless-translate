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

export async function requestReplacementModel(request: ModelRequest): Promise<string> {
  const response: Response = await fetch(request.endpoint, {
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
