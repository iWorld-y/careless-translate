import type {
  ParagraphInput,
  ParagraphReplacement,
} from "../domain/types";

export const TOGGLE_ORIGINAL_MODE_MESSAGE: string = "careless-translate:toggle-original-mode";
export const SET_PAGE_MODE_MESSAGE: string = "careless-translate:set-page-mode";
export const REQUEST_REPLACEMENTS_MESSAGE: string = "careless-translate:request-replacements";
export const TEST_CONNECTION_MESSAGE: string = "careless-translate:test-connection";

export type PageMode = "mixed" | "original";

export interface ToggleOriginalModeMessage {
  type: typeof TOGGLE_ORIGINAL_MODE_MESSAGE;
}

export interface SetPageModeMessage {
  type: typeof SET_PAGE_MODE_MESSAGE;
  mode: PageMode;
}

export function createToggleOriginalModeMessage(): ToggleOriginalModeMessage {
  return {
    type: TOGGLE_ORIGINAL_MODE_MESSAGE,
  };
}

export function createSetPageModeMessage(mode: PageMode): SetPageModeMessage {
  return {
    type: SET_PAGE_MODE_MESSAGE,
    mode,
  };
}

/** 请求来源：replace 走正常换词流程；reshow 只回缓存不发模型。 */
export type ReplacementRequestSource = "replace" | "reshow";

export interface ReplacementRequest {
  pageUrl: string;
  model: string;
  paragraphs: ParagraphInput[];
  source?: ReplacementRequestSource;
}

export interface ReplacementRequestMessage {
  type: typeof REQUEST_REPLACEMENTS_MESSAGE;
  payload: ReplacementRequest;
}

export interface ReplacementResponse {
  paragraphs: ParagraphReplacement[];
  error?: string;
}

export interface TestConnectionRequest {
  apiEndpoint: string;
  apiKey: string;
  model: string;
}

export interface TestConnectionMessage {
  type: typeof TEST_CONNECTION_MESSAGE;
  payload: TestConnectionRequest;
}

export type TestConnectionErrorCode = "invalid-key" | "unreachable";

export interface TestConnectionResponse {
  ok: boolean;
  errorCode?: TestConnectionErrorCode;
  error?: string;
}

export function createTestConnectionMessage(
  payload: TestConnectionRequest,
): TestConnectionMessage {
  return {
    type: TEST_CONNECTION_MESSAGE,
    payload,
  };
}

export function isTestConnectionMessage(value: unknown): value is TestConnectionMessage {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate: Partial<TestConnectionMessage> = value as Partial<TestConnectionMessage>;

  return (
    candidate.type === TEST_CONNECTION_MESSAGE &&
    typeof candidate.payload === "object" &&
    candidate.payload !== null &&
    typeof (candidate.payload as TestConnectionRequest).apiEndpoint === "string" &&
    typeof (candidate.payload as TestConnectionRequest).apiKey === "string" &&
    typeof (candidate.payload as TestConnectionRequest).model === "string"
  );
}

export function createReplacementRequestMessage(
  payload: ReplacementRequest,
): ReplacementRequestMessage {
  return {
    type: REQUEST_REPLACEMENTS_MESSAGE,
    payload,
  };
}

export function isReplacementRequestMessage(
  value: unknown,
): value is ReplacementRequestMessage {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate: Partial<ReplacementRequestMessage> = value as Partial<ReplacementRequestMessage>;

  return candidate.type === REQUEST_REPLACEMENTS_MESSAGE && typeof candidate.payload?.pageUrl === "string";
}

async function sendMessageToActiveTab(message: ToggleOriginalModeMessage | SetPageModeMessage): Promise<void> {
  if (typeof chrome === "undefined" || !chrome.tabs?.query || !chrome.tabs?.sendMessage) {
    return;
  }

  const tabs: chrome.tabs.Tab[] = await chrome.tabs.query({
    active: true,
    currentWindow: true,
  });

  const activeTabId: number | undefined = tabs[0]?.id;

  if (typeof activeTabId !== "number") {
    return;
  }

  await chrome.tabs.sendMessage(activeTabId, message);
}

export async function broadcastToggleOriginalMode(): Promise<void> {
  await sendMessageToActiveTab(createToggleOriginalModeMessage());
}

export async function broadcastSetPageMode(mode: PageMode): Promise<void> {
  await sendMessageToActiveTab(createSetPageModeMessage(mode));
}
