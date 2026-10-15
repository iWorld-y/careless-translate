import { getDefaultSettings } from "./defaults";
import { hasChromeStorage } from "./storage-env";
import type { ExtensionSettings } from "../domain/types";

const SETTINGS_KEY = "settings" as const;

let memorySettings: ExtensionSettings = getDefaultSettings();

export async function loadSettings(): Promise<ExtensionSettings> {
  if (!hasChromeStorage()) {
    return { ...memorySettings, domainBlacklist: [...memorySettings.domainBlacklist] };
  }

  const result: { settings?: Record<string, unknown> } = await chrome.storage.local.get(SETTINGS_KEY);
  const storedSettings: Record<string, unknown> = result.settings ?? {};

  // 旧版本存储可能残留 difficulty/density 字段，读取时剥离，保存时不再写回。
  delete storedSettings.difficulty;
  delete storedSettings.density;

  return {
    ...getDefaultSettings(),
    ...(storedSettings as Partial<ExtensionSettings>),
    domainBlacklist:
      (storedSettings.domainBlacklist as string[] | undefined) ?? getDefaultSettings().domainBlacklist,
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
