import { defineConfig } from "wxt";

export default defineConfig({
  modules: ["@wxt-dev/module-react"],
  manifest: {
    name: "Careless Translate",
    description: "Blend English vocabulary into Chinese reading.",
    permissions: ["storage"],
    host_permissions: [
      "https://api.openai.com/*",
      "https://api.longcat.chat/*",
      "http://127.0.0.1/*",
      "http://localhost/*",
    ],
  },
});
