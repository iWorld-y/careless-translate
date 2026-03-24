import { defineBackground } from "wxt/utils/define-background";

import { registerMessageRouter } from "../src/background/message-router";

export default defineBackground(() => {
  registerMessageRouter();
  console.info("Careless Translate background ready");
});
