import { createReplacementService, type ReplacementService } from "./replacement-service";
import {
  isReplacementRequestMessage,
  TOGGLE_ORIGINAL_MODE_MESSAGE,
  type ReplacementResponse,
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

    if (!isReplacementRequestMessage(message)) {
      return false;
    }

    void replacementService
      .getReplacements(message.payload)
      .then((response: ReplacementResponse) => {
        sendResponse(response);
      })
      .catch((error: unknown) => {
        sendResponse({
          paragraphs: [],
          error: error instanceof Error ? error.message : "Unknown error",
        });
      });

    return true;
  });
}
