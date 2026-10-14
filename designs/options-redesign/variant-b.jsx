/* variant-b.jsx — 方向 B：分组卡片紧凑布局。
 * 保留"卡片分组"的心智（与 popup 的分块节奏一致），但：
 * - 砍掉 hero 与展示卡，顶栏即标题；
 * - 卡片内双列网格，Endpoint 与模型并排，垂直长度减半；
 * - 连接测试内联在 API Key 行的下方，而不是单独占一节。
 * 与方向 A 的差异点：横向分区感更强，适合未来长出更多设置分组。 */

const { useState } = React;

const variantBStyles = `
.opt-b {
  width: 860px;
  max-width: 100%;
  border: 3px solid var(--fg);
  border-radius: var(--radius-md);
  background: var(--bg);
  box-shadow: 10px 10px 0 var(--fg);
  overflow: hidden;
}
.opt-b__topbar {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 14px 28px;
  background: var(--bg);
  border-bottom: 3px solid var(--fg);
}
.opt-b__topbar .aa-mark { width: 40px; height: 40px; font-size: 15px; }
.opt-b__topbar-title { font-family: var(--font-display); font-size: var(--text-lg); line-height: var(--leading-tight); }
.opt-b__topbar-sub { font-size: var(--text-xs); color: var(--muted); font-weight: 600; }
.opt-b__topbar-tag { margin-left: auto; }

.opt-b__body { padding: 20px 28px 4px; display: grid; gap: 16px; }

/* 分组卡片：surface 纸面 + 粗描边，编号窄条用 meta 色 */
.b-card {
  border: 3px solid var(--fg);
  border-radius: var(--radius-md);
  background: var(--surface);
  overflow: hidden;
}
.b-card__head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 18px;
  background: var(--surface-warm);
  border-bottom: 3px solid var(--fg);
}
.b-card__index {
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.08em;
  border: 2px solid var(--fg);
  border-radius: var(--radius-sm);
  background: var(--accent);
  color: var(--accent-on);
  padding: 1px 7px;
}
.b-card__head h2 { font-family: var(--font-display); font-size: var(--text-sm); }
.b-card__head .hint { margin-left: auto; font-size: 11px; color: var(--fg-2); font-weight: 600; }
.b-card__body { padding: 14px 18px 16px; display: grid; gap: 14px; }

.b-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
.b-grid--full { grid-template-columns: 1fr; }

.b-field { display: grid; gap: 6px; min-width: 0; }
.b-field__label { font-size: var(--text-xs); font-weight: 800; letter-spacing: 0.02em; }
.b-field__label .req { color: var(--meta); }

.b-input-shell { display: flex; gap: 8px; }
.b-input-shell .control { flex: 1; min-width: 0; }
.b-input-shell .btn { flex: none; min-width: 64px; padding: 8px 12px; font-size: var(--text-xs); }

/* 预设 chips 行 */
.b-presets { display: flex; gap: 8px; flex-wrap: wrap; }
.b-preset {
  border: 2px solid var(--fg);
  border-radius: var(--radius-pill);
  background: var(--surface);
  font-size: var(--text-xs);
  font-weight: 800;
  padding: 5px 14px;
  cursor: pointer;
  transition: transform var(--motion-fast) var(--ease), box-shadow var(--motion-fast) var(--ease), background var(--motion-fast) var(--ease);
}
.b-preset:hover { background: var(--surface-warm); transform: translate(-1px, -1px); box-shadow: 2px 2px 0 var(--fg); }
.b-preset[aria-pressed="true"] { background: var(--fg); color: var(--bg); box-shadow: 2px 2px 0 var(--fg); }

/* 内联测试条：输入行下方 */
.b-test {
  display: flex;
  align-items: center;
  gap: 10px;
  border-top: 2px dashed var(--border);
  padding-top: 10px;
}
.b-test__btn { min-width: 96px; }
.b-test__text { font-size: var(--text-xs); font-weight: 700; min-width: 0; }
.b-test__text[data-state="ok"] { color: var(--success); }
.b-test__text[data-state="err"] { color: var(--danger); }
.b-test__text[data-state="testing"] { color: var(--fg-2); }

/* 黑名单标签（复用共享 DomainTagInput 的类名） */
.domain-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  border: 3px solid var(--fg);
  border-radius: var(--radius-sm);
  background: var(--bg);
  padding: 6px 8px;
  cursor: text;
}
.domain-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-family: var(--font-mono);
  font-size: 12px;
  font-weight: 700;
  border: 2px solid var(--fg);
  border-radius: var(--radius-sm);
  background: var(--surface-warm);
  padding: 2px 4px 2px 8px;
}
.domain-tag__remove {
  border: none;
  background: var(--fg);
  color: var(--bg);
  width: 16px;
  height: 16px;
  border-radius: 3px;
  font-size: 11px;
  line-height: 1;
  cursor: pointer;
  display: grid;
  place-items: center;
  padding: 0;
}
.domain-tag__remove:hover { background: var(--danger); color: #fff; }
.domain-tags__input {
  flex: 1;
  min-width: 140px;
  border: none;
  background: transparent;
  font-family: var(--font-mono);
  font-size: 12.5px;
  font-weight: 600;
  padding: 4px;
  color: var(--fg);
}
.domain-tags__input:focus { outline: none; }

/* sticky footer */
.opt-b__footer {
  position: sticky;
  bottom: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 28px;
  background: var(--bg);
  border-top: 3px solid var(--fg);
}
.b-save-status {
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  font-weight: 800;
  letter-spacing: 0.04em;
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.b-save-status::before {
  content: "";
  width: 9px;
  height: 9px;
  flex: none;
  border: 2px solid currentColor;
  border-radius: 50%;
  background: currentColor;
}
.b-save-status[data-state="saved"] { color: var(--success); }
.b-save-status[data-state="dirty"] { color: var(--meta); }
.b-save-status[data-state="saving"] { color: var(--fg-2); }
.opt-b__footer-actions { display: flex; gap: 10px; }

@media (max-width: 720px) {
  .b-grid { grid-template-columns: 1fr; }
  .opt-b__topbar, .opt-b__body, .opt-b__footer { padding-left: 18px; padding-right: 18px; }
  .opt-b__body { padding-bottom: 16px; }
}
`;

function VariantB({ state, test }) {
  const { draft, dirty, saveState, update, save, discard } = state;
  const { testState, testMessage, runTest } = test;
  const [keyVisible, setKeyVisible] = useState(false);
  const presetId = PROVIDER_PRESETS.find((preset) => preset.endpoint === draft.apiEndpoint)?.id ?? null;

  function statusLine() {
    if (saveState === "saving") return { state: "saving", text: "正在保存更改…" };
    if (saveState === "error") return { state: "dirty", text: "保存失败，请重试" };
    if (!dirty) return { state: "saved", text: "设置已保存" };
    return { state: "dirty", text: "有未保存的修改" };
  }
  const status = statusLine();

  function applyPreset(preset) {
    update({ apiEndpoint: preset.endpoint, model: preset.model });
  }

  return (
    <div className="opt-b" data-screen-label="方向B 分组卡片">
      <style>{variantBStyles}</style>

      <div className="opt-b__topbar">
        <div className="aa-mark" aria-hidden="true">Aa</div>
        <div>
          <div className="opt-b__topbar-title">粗心 Translate 设置</div>
          <div className="opt-b__topbar-sub">模型服务 · 站点黑名单</div>
        </div>
        <span className="chip opt-b__topbar-tag">v0.1.0</span>
      </div>

      <div className="opt-b__body">
        <section className="b-card" aria-label="模型服务">
          <div className="b-card__head">
            <span className="b-card__index" aria-hidden="true">01</span>
            <h2>模型服务</h2>
            <span className="hint">替换请求只发给你在这里填的服务商</span>
          </div>
          <div className="b-card__body">
            <div className="b-field">
              <span className="b-field__label">服务商预设</span>
              <div className="b-presets" role="group" aria-label="服务商预设">
                {PROVIDER_PRESETS.map((preset) => (
                  <button
                    type="button"
                    key={preset.id}
                    className="b-preset"
                    aria-pressed={presetId === preset.id}
                    onClick={() => applyPreset(preset)}
                  >
                    {preset.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="b-grid b-grid--full">
              <div className="b-field">
                <label className="b-field__label" htmlFor="opt-b-key">API Key <span className="req">*</span></label>
                <div className="b-input-shell">
                  <input
                    className="control mono"
                    id="opt-b-key"
                    type={keyVisible ? "text" : "password"}
                    autoComplete="off"
                    spellCheck={false}
                    value={draft.apiKey}
                    placeholder="sk-..."
                    onChange={(event) => update({ apiKey: event.target.value })}
                  />
                  <button type="button" className="btn" onClick={() => setKeyVisible(!keyVisible)}>
                    {keyVisible ? "隐藏" : "显示"}
                  </button>
                </div>
              </div>
            </div>

            <div className="b-grid">
              <div className="b-field">
                <label className="b-field__label" htmlFor="opt-b-endpoint">Endpoint</label>
                <input
                  className="control mono"
                  id="opt-b-endpoint"
                  type="url"
                  spellCheck={false}
                  value={draft.apiEndpoint}
                  placeholder="https://api.openai.com/v1/chat/completions"
                  onChange={(event) => {
                    update({ apiEndpoint: event.target.value });
                  }}
                />
              </div>
              <div className="b-field">
                <label className="b-field__label" htmlFor="opt-b-model">模型</label>
                <input
                  className="control mono"
                  id="opt-b-model"
                  type="text"
                  list="opt-b-models"
                  spellCheck={false}
                  value={draft.model}
                  placeholder="gpt-4o-mini"
                  onChange={(event) => update({ model: event.target.value })}
                />
                <datalist id="opt-b-models">
                  {MODEL_SUGGESTIONS.map((model) => (
                    <option value={model} key={model} />
                  ))}
                </datalist>
              </div>
            </div>

            <div className="b-test">
              <button
                type="button"
                className="btn b-test__btn"
                disabled={testState === "testing"}
                onClick={() => runTest(draft.apiEndpoint)}
              >
                {testState === "testing" ? "测试中…" : "测试连接"}
              </button>
              <span className="b-test__text" data-state={testState} aria-live="polite">
                {testMessage || "填好配置后测试一次，避免保存了不可用的 Key"}
              </span>
            </div>
          </div>
        </section>

        <section className="b-card" aria-label="站点黑名单">
          <div className="b-card__head">
            <span className="b-card__index" aria-hidden="true">02</span>
            <h2>站点黑名单</h2>
            <span className="hint">这些站点不插入英文替换词</span>
          </div>
          <div className="b-card__body">
            <div className="b-field">
              <span className="b-field__label">域名列表</span>
              <DomainTagInput
                domains={draft.domainBlacklist}
                onChange={(domainBlacklist) => update({ domainBlacklist })}
                inputId="opt-b-domains"
              />
            </div>
          </div>
        </section>
      </div>

      <div className="opt-b__footer">
        <span className="b-save-status" data-state={status.state} role="status">{status.text}</span>
        <div className="opt-b__footer-actions">
          <button type="button" className="btn" disabled={!dirty || saveState === "saving"} onClick={discard}>
            取消更改
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!dirty || saveState === "saving"}
            onClick={save}
          >
            {saveState === "saving" ? "保存中…" : "保存设置"}
          </button>
        </div>
      </div>
    </div>
  );
}

Object.assign(window, { VariantB });
