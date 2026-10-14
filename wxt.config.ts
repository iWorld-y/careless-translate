import { defineConfig } from "wxt";

export default defineConfig({
  modules: ["@wxt-dev/module-react"],
  manifest: {
    name: "Careless Translate",
    description: "Blend English vocabulary into Chinese reading.",
    permissions: ["storage"],
    // 用户自填模型端点，主机不固定，放开全部主机权限。
    host_permissions: ["<all_urls>"],
  },
});
