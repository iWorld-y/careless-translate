import { useEffect, useMemo, useState } from "react";

import { getDefaultSettings } from "../../src/config/defaults";
import { loadSettings, saveSettings } from "../../src/config/storage";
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

function cloneSettings(settings: ExtensionSettings): ExtensionSettings {
  return {
    ...settings,
    domainBlacklist: [...settings.domainBlacklist],
  };
}

function areSettingsEqual(left: ExtensionSettings, right: ExtensionSettings): boolean {
  if (
    left.enabled !== right.enabled ||
    left.difficulty !== right.difficulty ||
    left.density !== right.density ||
    left.apiKey !== right.apiKey ||
    left.apiEndpoint !== right.apiEndpoint ||
    left.model !== right.model ||
    left.debug !== right.debug ||
    left.domainBlacklist.length !== right.domainBlacklist.length
  ) {
    return false;
  }

  return left.domainBlacklist.every((value: string, index: number) => {
    return value === right.domainBlacklist[index];
  });
}

type SaveState = "idle" | "saving" | "saved" | "error";

export default function App() {
  const defaultSettings: ExtensionSettings = getDefaultSettings();
  const apiKeyInputId = "careless-translate-options-api-key";
  const endpointInputId = "careless-translate-options-endpoint";
  const modelInputId = "careless-translate-options-model";
  const blacklistInputId = "careless-translate-options-blacklist";
  const [savedSettings, setSavedSettings] = useState<ExtensionSettings>(defaultSettings);
  const [draftSettings, setDraftSettings] = useState<ExtensionSettings>(defaultSettings);
  const [isApiKeyVisible, setIsApiKeyVisible] = useState<boolean>(false);
  const [saveState, setSaveState] = useState<SaveState>("idle");

  useEffect(() => {
    void loadSettings().then((storedSettings: ExtensionSettings) => {
      const nextSettings: ExtensionSettings = cloneSettings(storedSettings);

      setSavedSettings(nextSettings);
      setDraftSettings(nextSettings);
    });
  }, []);

  const blacklistValue: string = useMemo(() => {
    return toTextareaValue(draftSettings.domainBlacklist);
  }, [draftSettings.domainBlacklist]);

  const hasUnsavedChanges: boolean = useMemo(() => {
    return !areSettingsEqual(savedSettings, draftSettings);
  }, [draftSettings, savedSettings]);

  const isSaving: boolean = saveState === "saving";

  function handleDraftChange(partialSettings: Partial<ExtensionSettings>): void {
    if (isSaving) {
      return;
    }

    setDraftSettings((currentSettings: ExtensionSettings) => {
      return {
        ...currentSettings,
        ...partialSettings,
        domainBlacklist: partialSettings.domainBlacklist ?? currentSettings.domainBlacklist,
      };
    });

    setSaveState("idle");
  }

  async function handleSave(): Promise<void> {
    const nextSavedSettings: ExtensionSettings = cloneSettings(draftSettings);

    setSaveState("saving");

    try {
      await saveSettings(nextSavedSettings);

      setSavedSettings(nextSavedSettings);
      setDraftSettings(nextSavedSettings);
      setSaveState("saved");
    } catch {
      setSaveState("error");
    }
  }

  function handleReset(): void {
    setDraftSettings(cloneSettings(savedSettings));
    setIsApiKeyVisible(false);
    setSaveState("idle");
  }

  function getStatusText(): string {
    if (saveState === "saving") {
      return "正在保存更改...";
    }

    if (saveState === "saved") {
      return "设置已保存";
    }

    if (saveState === "error") {
      return "保存失败，请重试";
    }

    if (hasUnsavedChanges) {
      return "你有未保存的修改";
    }

    return "当前配置已同步";
  }

  return (
    <div className="options-page">
      <header className="options-page__topbar">
        <div className="options-page__brand">
          <span aria-hidden="true" className="options-page__brand-mark">
            Aa
          </span>
          <div>
            <p className="options-page__eyebrow">Careless Translate</p>
            <h1 className="options-page__brand-title">粗心 Translate</h1>
          </div>
        </div>
      </header>

      <main className="options-page__content">
        <section className="options-page__hero">
          <p className="options-page__hero-kicker">Settings Studio</p>
          <h2>Settings</h2>
          <p>
            按参考稿重构后的设置中心，用更清晰的卡片和操作区来管理模型配置与站点黑名单。
          </p>
        </section>

        <div className="options-page__stack">
          <section className="options-section">
            <div className="options-section__heading">
              <span aria-hidden="true" className="options-section__icon">
                01
              </span>
              <h3>API Configuration</h3>
            </div>

            <div className="options-card options-card--dense">
              <div className="options-field options-field--full">
                <label className="options-field__label" htmlFor={apiKeyInputId}>
                  API Key
                </label>
                <div className="options-field__input-shell">
                  <input
                    aria-label="API Key"
                    autoComplete="off"
                    className="brutal-control"
                    disabled={isSaving}
                    id={apiKeyInputId}
                    onChange={(event) => {
                      handleDraftChange({ apiKey: event.target.value });
                    }}
                    placeholder="sk-..."
                    type={isApiKeyVisible ? "text" : "password"}
                    value={draftSettings.apiKey}
                  />
                  <button
                    aria-label={isApiKeyVisible ? "隐藏密钥" : "显示密钥"}
                    className="brutal-btn options-field__trailing-action"
                    disabled={isSaving}
                    onClick={() => {
                      setIsApiKeyVisible((currentValue: boolean) => !currentValue);
                    }}
                    type="button"
                  >
                    {isApiKeyVisible ? "隐藏" : "显示"}
                  </button>
                </div>
              </div>

              <div className="options-grid">
                <div className="options-field">
                  <label className="options-field__label" htmlFor={endpointInputId}>
                    LLM Endpoint
                  </label>
                  <input
                    aria-label="LLM Endpoint"
                    className="brutal-control"
                    disabled={isSaving}
                    id={endpointInputId}
                    onChange={(event) => {
                      handleDraftChange({ apiEndpoint: event.target.value });
                    }}
                    placeholder="https://api.openai.com/v1/chat/completions"
                    type="url"
                    value={draftSettings.apiEndpoint}
                  />
                </div>

                <div className="options-field">
                  <label className="options-field__label" htmlFor={modelInputId}>
                    模型
                  </label>
                  <input
                    aria-label="模型"
                    className="brutal-control"
                    disabled={isSaving}
                    id={modelInputId}
                    list="careless-translate-models"
                    onChange={(event) => {
                      handleDraftChange({ model: event.target.value });
                    }}
                    placeholder="gpt-4o-mini"
                    type="text"
                    value={draftSettings.model}
                  />
                  <datalist id="careless-translate-models">
                    <option value="gpt-4o-mini" />
                    <option value="gpt-4o" />
                    <option value="claude-3-7-sonnet" />
                    <option value="gemini-2.5-pro" />
                  </datalist>
                </div>
              </div>
            </div>
          </section>

          <section className="options-section">
            <div className="options-section__heading">
              <span aria-hidden="true" className="options-section__icon">
                02
              </span>
              <h3>Blacklist / 黑名单</h3>
            </div>

            <div className="options-card">
              <div className="options-card__copy">
                <h4>黑名单域名</h4>
                <p>每行一个域名。出现在这里的站点不会自动插入英文替换词。</p>
              </div>

              <div className="options-field options-field--full">
                <label className="options-field__label options-field__label--sr-only" htmlFor={blacklistInputId}>
                  域名黑名单
                </label>
                <textarea
                  aria-label="域名黑名单"
                  className="brutal-control"
                  disabled={isSaving}
                  id={blacklistInputId}
                  onChange={(event) => {
                    handleDraftChange({ domainBlacklist: fromTextareaValue(event.target.value) });
                  }}
                  placeholder="example.com"
                  rows={6}
                  value={blacklistValue}
                />
              </div>
            </div>
          </section>

          <section className="options-showcase" aria-label="功能展示卡片">
            <div className="options-showcase__badge">PRO FLOW</div>
            <h3>Real-time semantic context enabled</h3>
            <p>
              保留参考稿的展示层气质，用抽象光带和渐变面板强调这是一个偏编辑台风格的设置页。
            </p>
            <div aria-hidden="true" className="options-showcase__orbits">
              <span className="options-showcase__orbit options-showcase__orbit--large" />
              <span className="options-showcase__orbit options-showcase__orbit--medium" />
              <span className="options-showcase__orbit options-showcase__orbit--small" />
            </div>
          </section>
        </div>
      </main>

      <footer className="options-page__footer">
        <div className="options-page__footer-inner">
          <div className="options-page__status" role="status">
            {getStatusText()}
          </div>

          <div className="options-page__actions">
            <button
              className="brutal-btn options-page__action options-page__action--secondary"
              disabled={!hasUnsavedChanges || isSaving}
              onClick={handleReset}
              type="button"
            >
              取消更改
            </button>
            <button
              className="brutal-btn options-page__action options-page__action--primary"
              disabled={!hasUnsavedChanges || isSaving}
              onClick={() => {
                void handleSave();
              }}
              type="button"
            >
              {isSaving ? "保存中..." : "保存设置"}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
