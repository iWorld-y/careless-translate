import { useEffect, useState } from "react";

import {
  loadReplacementError,
  type RuntimeDiagnostic,
} from "../../src/config/diagnostics";
import { getDefaultSettings } from "../../src/config/defaults";
import { loadSettings, updateSettings } from "../../src/config/storage";
import type { DensityLevel, DifficultyLevel, ExtensionSettings } from "../../src/domain/types";
import { broadcastSetPageMode } from "../../src/shared/message";
import { getExtensionVersion } from "../../src/config/extension-version";

const EXTENSION_VERSION: string = getExtensionVersion();

const DIFFICULTY_OPTIONS: Array<{ value: DifficultyLevel; label: string }> = [
  { value: "basic", label: "基础" },
  { value: "intermediate", label: "进阶" },
  { value: "advanced", label: "高级" },
  { value: "professional", label: "专业" },
];

const DENSITY_OPTIONS: Array<{ value: DensityLevel; label: string }> = [
  { value: "low", label: "低" },
  { value: "medium", label: "中" },
  { value: "high", label: "高" },
];

const DIFFICULTY_LABELS: Record<DifficultyLevel, string> = {
  basic: "基础",
  intermediate: "进阶",
  advanced: "高级",
  professional: "专业",
};

const DENSITY_LABELS: Record<DensityLevel, string> = {
  low: "低",
  medium: "中",
  high: "高",
};

interface SegmentOption<T extends string> {
  value: T;
  label: string;
}

function SegmentGroup<T extends string>({
  ariaLabel,
  options,
  labels,
  value,
  disabled,
  onSelect,
}: {
  ariaLabel: string;
  options: Array<SegmentOption<T>>;
  labels: Record<T, string>;
  value: T;
  disabled: boolean;
  onSelect: (nextValue: T) => void;
}) {
  return (
    <div
      aria-label={ariaLabel}
      className="brutal-seg"
      role="radiogroup"
    >
      {options.map((option) => {
        const isChecked: boolean = option.value === value;

        return (
          <button
            aria-checked={isChecked}
            aria-label={option.label}
            className="brutal-seg__item"
            disabled={disabled}
            key={option.value}
            onClick={() => {
              if (!isChecked) {
                onSelect(option.value);
              }
            }}
            role="radio"
            type="button"
          >
            {labels[option.value]}
          </button>
        );
      })}
    </div>
  );
}

function formatDiagnosticMessage(diagnostic: RuntimeDiagnostic): string {
  if (/status 401|status 403/i.test(diagnostic.message)) {
    return "API Key 无效或没有权限，请到设置页检查";
  }

  if (/status 4\d\d/.test(diagnostic.message)) {
    return `模型请求被拒绝（${diagnostic.message}），请检查模型名称与 Endpoint`;
  }

  if (/status 5\d\d/.test(diagnostic.message)) {
    return `模型服务暂时不可用（${diagnostic.message}），请稍后重试`;
  }

  if (/Failed to fetch|NetworkError/i.test(diagnostic.message)) {
    return "无法连接模型服务，请检查 Endpoint 地址与网络";
  }

  return `模型请求失败：${diagnostic.message}`;
}

export default function App() {
  const [settings, setSettings] = useState<ExtensionSettings>(getDefaultSettings());
  const [diagnostic, setDiagnostic] = useState<RuntimeDiagnostic | null>(null);

  useEffect(() => {
    void loadSettings().then((storedSettings: ExtensionSettings) => {
      setSettings(storedSettings);
    });

    void loadReplacementError().then((runtimeDiagnostic: RuntimeDiagnostic | null) => {
      setDiagnostic(runtimeDiagnostic);
    });

    if (typeof chrome === "undefined" || !chrome.storage?.onChanged) {
      return;
    }

    const handleStorageChange = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string,
    ): void => {
      if (areaName !== "local" || !changes.lastReplacementError) {
        return;
      }

      const nextDiagnostic: unknown = changes.lastReplacementError.newValue;

      setDiagnostic(
        nextDiagnostic && typeof nextDiagnostic === "object" && "message" in nextDiagnostic
          ? (nextDiagnostic as RuntimeDiagnostic)
          : null,
      );
    };

    chrome.storage.onChanged.addListener(handleStorageChange);

    return () => {
      chrome.storage.onChanged.removeListener(handleStorageChange);
    };
  }, []);

  async function handleChange(
    partialSettings: Partial<ExtensionSettings>,
  ): Promise<void> {
    const nextSettings: ExtensionSettings = await updateSettings(partialSettings);

    setSettings(nextSettings);
  }

  function handleOpenOptions(): void {
    if (typeof chrome === "undefined" || !chrome.runtime?.openOptionsPage) {
      return;
    }

    void chrome.runtime.openOptionsPage();
  }

  const isEnabled: boolean = settings.enabled;
  const stateText: string = isEnabled ? "开 · 插入英文词" : "关 · 已还原原文";

  return (
    <main className="popup">
      <header className="popup__head">
        <span aria-hidden="true" className="popup__aa-mark">
          Aa
        </span>
        <div className="popup__head-text">
          <p className="popup__title">粗心 Translate</p>
          <p className="popup__sub">混合阅读 · 在浏览中记住单词</p>
        </div>
        <button
          aria-label="打开设置页"
          className="brutal-btn popup__settings-btn"
          onClick={handleOpenOptions}
          type="button"
        >
          设置
        </button>
      </header>

      {diagnostic ? (
        <section aria-live="polite" className="popup__error" role="status">
          <p className="popup__error-text">{formatDiagnosticMessage(diagnostic)}</p>
          <button
            aria-label="前往设置修复"
            className="popup__error-action"
            onClick={handleOpenOptions}
            type="button"
          >
            去设置 →
          </button>
        </section>
      ) : null}

      <section className="popup__row">
        <div className="popup__mix-row">
          <div className="popup__mix-text">
            <div className="popup__row-head">
              <span className="popup__row-label">混合模式</span>
              <span className={`brutal-chip${isEnabled ? " brutal-chip--on" : ""}`}>
                {stateText}
              </span>
            </div>
            <p className="popup__row-desc">
              默认不改动页面。按 Option+A（Mac）/ Alt+A（Windows）开始替换本页中文词为英文，再按一次还原。
            </p>
          </div>
          <button
            aria-checked={isEnabled}
            aria-label="混合模式开关"
            className="brutal-toggle"
            disabled={false}
            onClick={() => {
              const enabled: boolean = !isEnabled;

              void handleChange({ enabled }).then(() => {
                void broadcastSetPageMode(enabled ? "mixed" : "original");
              });
            }}
            role="switch"
            type="button"
          >
            <span aria-hidden="true" className="brutal-toggle__knob" />
          </button>
        </div>
      </section>

      <section className="popup__row">
        <div className="popup__row-head">
          <span className="popup__row-label">难度</span>
          <span className="brutal-chip">{DIFFICULTY_LABELS[settings.difficulty]}</span>
        </div>
        <SegmentGroup
          ariaLabel="难度"
          disabled={false}
          labels={DIFFICULTY_LABELS}
          onSelect={(difficulty: DifficultyLevel) => {
            void handleChange({ difficulty });
          }}
          options={DIFFICULTY_OPTIONS}
          value={settings.difficulty}
        />
      </section>

      <section className="popup__row">
        <div className="popup__row-head">
          <span className="popup__row-label">密度</span>
          <span className="brutal-chip">{DENSITY_LABELS[settings.density]}</span>
        </div>
        <SegmentGroup
          ariaLabel="密度"
          disabled={false}
          labels={DENSITY_LABELS}
          onSelect={(density: DensityLevel) => {
            void handleChange({ density });
          }}
          options={DENSITY_OPTIONS}
          value={settings.density}
        />
      </section>

      <section className="popup__row">
        <button
          className="brutal-btn popup__restore-btn"
          onClick={() => {
            void handleChange({ enabled: false }).then(() => {
              void broadcastSetPageMode("original");
            });
          }}
          type="button"
        >
          原文模式 · 还原本页原文
        </button>
        <p className="popup__row-desc">
          一键关闭混合模式，并把本页所有已替换的英文词还原为中文原文（等效于再按一次 Option+A）。
        </p>
      </section>

      <footer className="popup__foot">
        <span className="popup__status">更改即时生效，无需保存</span>
        <span className="popup__ver">v{EXTENSION_VERSION}</span>
      </footer>
    </main>
  );
}
