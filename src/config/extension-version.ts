/** 读取扩展版本号（package.json 经 WXT 写入 manifest）；无 chrome API 时回退到 "0.0.0"。 */
export function getExtensionVersion(): string {
  if (typeof chrome === "undefined" || !chrome.runtime?.getManifest) {
    return "0.0.0";
  }

  return chrome.runtime.getManifest().version;
}
