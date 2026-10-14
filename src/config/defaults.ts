import type { ExtensionSettings } from "../domain/types";

const DEFAULT_SETTINGS: ExtensionSettings = {
  enabled: true,
  difficulty: "intermediate",
  density: "medium",
  apiKey: "",
  apiEndpoint: "",
  model: "",
  domainBlacklist: ["github.com", "mail.google.com"],
  debug: false,
};

export function getDefaultSettings(): ExtensionSettings {
  return {
    ...DEFAULT_SETTINGS,
    domainBlacklist: [...DEFAULT_SETTINGS.domainBlacklist],
  };
}
