import { useEffect, useState } from "react";

import { getDefaultSettings } from "../../src/config/defaults";
import { loadSettings, updateSettings } from "../../src/config/storage";
import type { DensityLevel, DifficultyLevel, ExtensionSettings } from "../../src/domain/types";
import { broadcastSetPageMode } from "../../src/shared/message";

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

  const isEnabled: boolean = settings.enabled;
  const stateText: string = isEnabled ? "开 · 插入英文词" : "关 · 已还原原文";

  return (
    <main className="popup">
      <header className="popup__head">
        <span aria-hidden="true" className="popup__aa-mark">
          Aa
        </span>
        <div>
          <p className="popup__title">粗心 Translate</p>
          <p className="popup__sub">混合阅读 · 在浏览中记住单词</p>
        </div>
      </header>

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
              开启后，当前页面正文中的部分中文词会按难度与密度替换为英文。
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
          一键关闭混合模式，并把本页所有已替换的英文词还原为中文原文。
        </p>
      </section>

      <footer className="popup__foot">
        <span className="popup__status">更改即时生效，无需保存</span>
        <span className="popup__ver">v0.1.0</span>
      </footer>
    </main>
  );
}
