import { useEffect, useMemo, useState } from "react";

import { getDefaultSettings } from "../../src/config/defaults";
import { loadSettings, saveSettings } from "../../src/config/storage";
import type { ExtensionSettings } from "../../src/domain/types";
import { createTestConnectionMessage, type TestConnectionErrorCode } from "../../src/shared/message";
import { DomainTagInput } from "./DomainTagInput";
import { getExtensionVersion } from "../../src/config/extension-version";

const EXTENSION_VERSION: string = getExtensionVersion();

/** 服务商预设：端点必须与 wxt.config.ts 的 host_permissions 白名单保持一致。 */
export const PROVIDER_PRESETS: Array<{
  id: string;
  name: string;
  endpoint: string;
  model: string;
}> = [
  {
    id: "openai",
    name: "OpenAI",
    endpoint: "https://api.openai.com/v1/chat/completions",
    model: "gpt-4o-mini",
  },
  {
    id: "longcat",
    name: "LongCat",
    endpoint: "https://api.longcat.chat/openai/v1/chat/completions",
    model: "LongCat-Flash",
  },
  {
    id: "local",
    name: "本地代理",
    endpoint: "http://127.0.0.1:3425/v1/chat/completions",
    model: "workbuddy/deepseek-v4.1-flash",
  },
];

const MODEL_SUGGESTIONS: string[] = ["gpt-4o-mini", "gpt-4o", "claude-3-7-sonnet", "gemini-2.5-pro"];

type TestState = "idle" | "testing" | "ok" | "err";

const TEST_STATE_TEXT: Record<TestState, string> = {
  idle: "填好配置后测试一次，避免保存了不可用的 Key",
  testing: "正在连接…",
  ok: "连接成功 · 模型可用",
  err: "请求失败 · 请检查 Endpoint 与 API Key",
};

function testErrorText(errorCode: TestConnectionErrorCode | undefined): string {
  if (errorCode === "invalid-key") {
    return "API Key 无效或没有权限";
  }

  return TEST_STATE_TEXT.err;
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
  const [savedSettings, setSavedSettings] = useState<ExtensionSettings>(defaultSettings);
  const [draftSettings, setDraftSettings] = useState<ExtensionSettings>(defaultSettings);
  const [isApiKeyVisible, setIsApiKeyVisible] = useState<boolean>(false);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [testState, setTestState] = useState<TestState>("idle");
  const [testErrorCode, setTestErrorCode] = useState<TestConnectionErrorCode | undefined>(undefined);

  useEffect(() => {
    void loadSettings().then((storedSettings: ExtensionSettings) => {
      const nextSettings: ExtensionSettings = cloneSettings(storedSettings);

      setSavedSettings(nextSettings);
      setDraftSettings(nextSettings);
    });
  }, []);

  const hasUnsavedChanges: boolean = useMemo(() => {
    return !areSettingsEqual(savedSettings, draftSettings);
  }, [draftSettings, savedSettings]);

  const isSaving: boolean = saveState === "saving";
  const activePresetId: string | null =
    PROVIDER_PRESETS.find((preset) => preset.endpoint === draftSettings.apiEndpoint)?.id ?? null;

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

  function handleApplyPreset(presetId: string): void {
    const preset = PROVIDER_PRESETS.find((candidate) => candidate.id === presetId);

    if (!preset) {
      return;
    }

    handleDraftChange({ apiEndpoint: preset.endpoint, model: preset.model });
  }

  function handleTestConnection(): void {
    if (testState === "testing") {
      return;
    }

    setTestState("testing");
    setTestErrorCode(undefined);

    const message = createTestConnectionMessage({
      apiEndpoint: draftSettings.apiEndpoint,
      apiKey: draftSettings.apiKey,
      model: draftSettings.model,
    });

    const respond = (response: unknown): void => {
      const result = response as { ok?: boolean; errorCode?: TestConnectionErrorCode };

      if (result?.ok) {
        setTestState("ok");
        setTestErrorCode(undefined);
        return;
      }

      setTestState("err");
      setTestErrorCode(result?.errorCode);
    };

    if (typeof chrome !== "undefined" && chrome.runtime?.sendMessage) {
      chrome.runtime.sendMessage(message, respond);
      return;
    }

    respond({ ok: false, errorCode: "unreachable" });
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
      return "正在保存更改…";
    }

    if (saveState === "saved") {
      return "设置已保存";
    }

    if (saveState === "error") {
      return "保存失败，请重试";
    }

    if (hasUnsavedChanges) {
      return "有未保存的修改";
    }

    return "设置已保存";
  }

  return (
    <div className="options-page">
      <header className="options-page__topbar">
        <div className="options-page__brand">
          <span aria-hidden="true" className="options-page__brand-mark">
            Aa
          </span>
          <div>
            <h1 className="options-page__brand-title">粗心 Translate 设置</h1>
            <p className="options-page__brand-sub">模型服务 · 站点黑名单</p>
          </div>
        </div>
        <span className="options-page__version">v{EXTENSION_VERSION}</span>
      </header>

      <main className="options-page__body">
        <section aria-label="模型服务" className="options-card">
          <div className="options-card__head">
            <span aria-hidden="true" className="options-card__index">
              01
            </span>
            <h2 className="options-card__title">模型服务</h2>
            <span className="options-card__hint">替换请求只发给你在这里填的服务商</span>
          </div>

          <div className="options-card__body">
            <div className="options-field">
              <span className="options-field__label">服务商预设</span>
              <div className="options-presets" role="group" aria-label="服务商预设">
                {PROVIDER_PRESETS.map((preset) => (
                  <button
                    aria-pressed={activePresetId === preset.id}
                    className="brutal-btn options-preset"
                    disabled={isSaving}
                    key={preset.id}
                    onClick={() => {
                      handleApplyPreset(preset.id);
                    }}
                    type="button"
                  >
                    {preset.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="options-field">
              <label className="options-field__label" htmlFor={apiKeyInputId}>
                API Key <span aria-hidden="true" className="options-field__req">*</span>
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
                  spellCheck={false}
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
                  spellCheck={false}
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
                  spellCheck={false}
                  type="text"
                  value={draftSettings.model}
                />
                <datalist id="careless-translate-models">
                  {MODEL_SUGGESTIONS.map((model: string) => (
                    <option key={model} value={model} />
                  ))}
                </datalist>
              </div>
            </div>

            <div className="options-test">
              <button
                className="brutal-btn options-test__btn"
                disabled={isSaving || testState === "testing"}
                onClick={handleTestConnection}
                type="button"
              >
                {testState === "testing" ? "测试中…" : "测试连接"}
              </button>
              <span aria-live="polite" className="options-test__text" data-state={testState}>
                {testState === "err" ? testErrorText(testErrorCode) : TEST_STATE_TEXT[testState]}
              </span>
            </div>
          </div>
        </section>

        <section aria-label="站点黑名单" className="options-card">
          <div className="options-card__head">
            <span aria-hidden="true" className="options-card__index">
              02
            </span>
            <h2 className="options-card__title">站点黑名单</h2>
            <span className="options-card__hint">这些站点不插入英文替换词</span>
          </div>

          <div className="options-card__body">
            <div className="options-field">
              <span className="options-field__label">域名列表</span>
              <DomainTagInput
                ariaLabel="域名黑名单"
                domains={draftSettings.domainBlacklist}
                inputId="careless-translate-options-blacklist"
                onChange={(domainBlacklist: string[]) => {
                  handleDraftChange({ domainBlacklist });
                }}
              />
            </div>
          </div>
        </section>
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
              {isSaving ? "保存中…" : "保存设置"}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
