import { createReplacementService, type ReplacementService } from "./replacement-service";
import { clearReplacementError, recordReplacementError } from "../config/diagnostics";
import { testConnection } from "../llm/client";
import {
  isReplacementRequestMessage,
  isTestConnectionMessage,
  TOGGLE_ORIGINAL_MODE_MESSAGE,
  type ReplacementResponse,
  type TestConnectionResponse,
} from "../shared/message";

export function registerMessageRouter(
  replacementService: ReplacementService = createReplacementService(),
): void {
  chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
    if (
      typeof message === "object" &&
      message !== null &&
      "type" in message &&
      message.type === TOGGLE_ORIGINAL_MODE_MESSAGE
    ) {
      sendResponse({ ok: true });
      return false;
    }

    if (isTestConnectionMessage(message)) {
      void testConnection(message.payload).then((result: TestConnectionResponse) => {
        sendResponse(result);
      });

      return true;
    }

    if (!isReplacementRequestMessage(message)) {
      return false;
    }

    void replacementService
      .getReplacements(message.payload)
      .then(async (response: ReplacementResponse) => {
        await clearReplacementError();
        sendResponse(response);
      })
      .catch(async (error: unknown) => {
        const errorMessage: string = error instanceof Error ? error.message : "Unknown error";

        await recordReplacementError(errorMessage);
        sendResponse({
          paragraphs: [],
          error: errorMessage,
        });
      });

    return true;
  });
}
