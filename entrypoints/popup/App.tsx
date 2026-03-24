import { useEffect, useState } from "react";

import { getDefaultSettings } from "../../src/config/defaults";
import { loadSettings, updateSettings } from "../../src/config/storage";
import type { DensityLevel, DifficultyLevel, ExtensionSettings } from "../../src/domain/types";
import { broadcastSetPageMode } from "../../src/shared/message";

export default function App() {
  const [settings, setSettings] = useState<ExtensionSettings>(getDefaultSettings());

  useEffect(() => {
    void loadSettings().then((storedSettings: ExtensionSettings) => {
      setSettings(storedSettings);
    });
  }, []);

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
        <span>混合模式</span>
        <input
          aria-label="混合模式"
          checked={settings.enabled}
          onChange={(event) => {
            const enabled: boolean = event.target.checked;

            void handleChange({ enabled }).then(() => {
              void broadcastSetPageMode(enabled ? "mixed" : "original");
            });
          }}
          type="checkbox"
        />
      </label>
      <label>
        <span>难度</span>
        <select
          aria-label="难度"
          onChange={(event) => {
            void handleChange({ difficulty: event.target.value as DifficultyLevel });
          }}
          value={settings.difficulty}
        >
          <option value="basic">基础</option>
          <option value="intermediate">进阶</option>
          <option value="advanced">高级</option>
          <option value="professional">专业</option>
        </select>
      </label>
      <label>
        <span>密度</span>
        <select
          aria-label="密度"
          onChange={(event) => {
            void handleChange({ density: event.target.value as DensityLevel });
          }}
          value={settings.density}
        >
          <option value="low">低</option>
          <option value="medium">中</option>
          <option value="high">高</option>
        </select>
      </label>
      <button
        onClick={() => {
          void handleChange({ enabled: false }).then(() => {
            void broadcastSetPageMode("original");
          });
        }}
        type="button"
      >
        原文模式
      </button>
    </main>
  );
}
