import { getDefaultSettings } from "./defaults";
import { hasChromeStorage } from "./storage-env";
import type { ExtensionSettings } from "../domain/types";

const SETTINGS_KEY = "settings" as const;

let memorySettings: ExtensionSettings = getDefaultSettings();

export async function loadSettings(): Promise<ExtensionSettings> {
  if (!hasChromeStorage()) {
    return { ...memorySettings, domainBlacklist: [...memorySettings.domainBlacklist] };
  }

  const result: { settings?: Partial<ExtensionSettings> } = await chrome.storage.local.get(SETTINGS_KEY);

  return {
    ...getDefaultSettings(),
    ...result.settings,
    domainBlacklist: result.settings?.domainBlacklist ?? getDefaultSettings().domainBlacklist,
  };
}

export async function saveSettings(settings: ExtensionSettings): Promise<void> {
  const clonedSettings: ExtensionSettings = {
    ...settings,
    domainBlacklist: [...settings.domainBlacklist],
  };

  memorySettings = clonedSettings;

  if (!hasChromeStorage()) {
    return;
  }

  await chrome.storage.local.set({
    [SETTINGS_KEY]: clonedSettings,
  });
}

export async function updateSettings(
  partialSettings: Partial<ExtensionSettings>,
): Promise<ExtensionSettings> {
  const currentSettings: ExtensionSettings = await loadSettings();
  const nextSettings: ExtensionSettings = {
    ...currentSettings,
    ...partialSettings,
    domainBlacklist: partialSettings.domainBlacklist ?? currentSettings.domainBlacklist,
  };

  await saveSettings(nextSettings);

  return nextSettings;
}
