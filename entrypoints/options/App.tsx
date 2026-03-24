import { useEffect, useMemo, useState } from "react";

import { getDefaultSettings } from "../../src/config/defaults";
import { loadSettings, updateSettings } from "../../src/config/storage";
import type { ExtensionSettings } from "../../src/domain/types";

function toTextareaValue(domainBlacklist: string[]): string {
  return domainBlacklist.join("\n");
}

function fromTextareaValue(value: string): string[] {
  return value
    .split("\n")
    .map((item: string) => item.trim())
    .filter((item: string) => item.length > 0);
}

export default function App() {
  const [settings, setSettings] = useState<ExtensionSettings>(getDefaultSettings());

  useEffect(() => {
    void loadSettings().then((storedSettings: ExtensionSettings) => {
      setSettings(storedSettings);
    });
  }, []);

  const blacklistValue: string = useMemo(() => {
    return toTextareaValue(settings.domainBlacklist);
  }, [settings.domainBlacklist]);

  async function handleChange(
    partialSettings: Partial<ExtensionSettings>,
  ): Promise<void> {
    const nextSettings: ExtensionSettings = await updateSettings(partialSettings);

    setSettings(nextSettings);
  }

  return (
    <main>
      <h1>粗心 Translate</h1>
      <label>
        <span>API Key</span>
        <input
          aria-label="API Key"
          onChange={(event) => {
            void handleChange({ apiKey: event.target.value });
          }}
          type="password"
          value={settings.apiKey}
        />
      </label>
      <label>
        <span>LLM Endpoint</span>
        <input
          aria-label="LLM Endpoint"
          onChange={(event) => {
            void handleChange({ apiEndpoint: event.target.value });
          }}
          type="url"
          value={settings.apiEndpoint}
        />
      </label>
      <label>
        <span>模型</span>
        <input
          aria-label="模型"
          onChange={(event) => {
            void handleChange({ model: event.target.value });
          }}
          type="text"
          value={settings.model}
        />
      </label>
      <label>
        <span>域名黑名单</span>
        <textarea
          aria-label="域名黑名单"
          onChange={(event) => {
            void handleChange({ domainBlacklist: fromTextareaValue(event.target.value) });
          }}
          rows={6}
          value={blacklistValue}
        />
      </label>
    </main>
  );
}
