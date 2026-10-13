/* variant-a.jsx — 方向 A：行式设置单。
 * chrome://settings 的信息密度 + 仓库的新粗野主义皮肤：
 * 每行 = 左侧标签与说明、右侧控件，一个 section 就是一张纸，没有卡片内的卡片。
 * 全页只有两个标题（模型服务 / 站点黑名单），零装饰层。 */

const { useState } = React;

const variantAStyles = `
.opt-a {
  width: 860px;
  max-width: 100%;
  border: 3px solid var(--fg);
  border-radius: var(--radius-md);
  background: var(--surface);
  box-shadow: 10px 10px 0 var(--fg);
  overflow: hidden;
}
.opt-a__topbar {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 14px 28px;
  background: var(--bg);
  border-bottom: 3px solid var(--fg);
}
.opt-a__topbar .aa-mark { width: 40px; height: 40px; font-size: 15px; }
.opt-a__topbar-title { font-family: var(--font-display); font-size: var(--text-lg); line-height: var(--leading-tight); }
.opt-a__topbar-sub { font-size: var(--text-xs); color: var(--muted); font-weight: 600; }
.opt-a__topbar-tag { margin-left: auto; }
.opt-a__section { padding: 18px 28px; border-bottom: 3px solid var(--fg); }
.opt-a__section:last-of-type { border-bottom: none; }
.opt-a__section-head {
  display: flex;
  align-items: baseline;
  gap: 10px;
  margin-bottom: 6px;
}
.opt-a__section-head h2 { font-family: var(--font-display); font-size: var(--text-base); }
.opt-a__section-head .hint { font-size: var(--text-xs); color: var(--muted); }

/* 行式布局：左标签右控件 */
.a-row {
  display: grid;
  grid-template-columns: 220px minmax(0, 1fr);
  gap: 20px;
  padding: 14px 0;
  border-bottom: 2px dashed var(--border);
  align-items: start;
}
.a-row:last-child { border-bottom: none; padding-bottom: 2px; }
.a-row__label { font-size: var(--text-sm); font-weight: 800; padding-top: 8px; }
.a-row__desc { margin-top: 2px; font-size: 11.5px; color: var(--muted); font-weight: 500; line-height: 1.5; }
.a-row__control { min-width: 0; }

.a-input-shell { display: flex; gap: 8px; }
.a-input-shell .control { flex: 1; min-width: 0; }
.a-input-shell .btn { flex: none; min-width: 72px; padding: 8px 12px; }

/* 预设行：小型服务商卡片，选中态描边加粗 */
.a-presets { display: flex; gap: 8px; }
.a-preset {
  flex: 1;
  border: 2px solid var(--fg);
  border-radius: var(--radius-sm);
  background: var(--surface);
  padding: 8px 12px;
  cursor: pointer;
  text-align: left;
  transition: transform var(--motion-fast) var(--ease), box-shadow var(--motion-fast) var(--ease), background var(--motion-fast) var(--ease);
}
.a-preset:hover { background: var(--surface-warm); transform: translate(-1px, -1px); box-shadow: 2px 2px 0 var(--fg); }
.a-preset[aria-pressed="true"] { background: var(--surface-warm); box-shadow: 3px 3px 0 var(--fg); border-width: 3px; padding: 7px 11px; }
.a-preset-name { font-size: var(--text-sm); font-weight: 800; }
.a-preset-endpoint { margin-top: 2px; font-family: var(--font-mono); font-size: 10.5px; color: var(--muted); word-break: break-all; }

/* 连接测试反馈 */
.a-test-line { display: flex; align-items: center; gap: 10px; margin-top: 8px; min-height: 28px; }
.a-test-text { font-size: var(--text-xs); font-weight: 700; }
.a-test-text[data-state="ok"] { color: var(--success); }
.a-test-text[data-state="err"] { color: var(--danger); }
.a-test-text[data-state="testing"] { color: var(--fg-2); }

/* 模型 datalist 提示 */
.a-model-row { display: flex; gap: 8px; }
.a-model-row .control { flex: 1; }

/* 黑名单标签 */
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

/* 底部保存条：只保留状态与两个动作 */
.opt-a__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 28px;
  background: var(--bg);
  border-top: 3px solid var(--fg);
}
.a-save-status {
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  font-weight: 800;
  letter-spacing: 0.04em;
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.a-save-status::before {
  content: "";
  width: 9px;
  height: 9px;
  flex: none;
  border: 2px solid currentColor;
  border-radius: 50%;
  background: currentColor;
}
.a-save-status[data-state="saved"] { color: var(--success); }
.a-save-status[data-state="dirty"] { color: var(--meta); }
.a-save-status[data-state="saving"] { color: var(--fg-2); }
.opt-a__footer-actions { display: flex; gap: 10px; }

@media (max-width: 720px) {
  .a-row { grid-template-columns: 1fr; gap: 6px; }
  .a-row__label { padding-top: 0; }
  .opt-a__topbar, .opt-a__section, .opt-a__footer { padding-left: 18px; padding-right: 18px; }
}
`;

function VariantA({ state, test }) {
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
    <div className="opt-a" data-screen-label="方向A 行式设置单">
      <style>{variantAStyles}</style>

      <div className="opt-a__topbar">
        <div className="aa-mark" aria-hidden="true">Aa</div>
        <div>
          <div className="opt-a__topbar-title">粗心 Translate 设置</div>
          <div className="opt-a__topbar-sub">模型服务 · 站点黑名单</div>
        </div>
        <span className="chip opt-a__topbar-tag">v0.1.0</span>
      </div>

      <section className="opt-a__section" aria-label="模型服务">
        <div className="opt-a__section-head">
          <h2>模型服务</h2>
          <span className="hint">替换请求只发给你在这里填的服务商</span>
        </div>

        <div className="a-row">
          <div>
            <div className="a-row__label">服务商预设</div>
            <div className="a-row__desc">一键填入端点与模型，避免手填不被允许的地址</div>
          </div>
          <div className="a-row__control">
            <div className="a-presets" role="group" aria-label="服务商预设">
              {PROVIDER_PRESETS.map((preset) => (
                <button
                  type="button"
                  key={preset.id}
                  className="a-preset"
                  aria-pressed={presetId === preset.id}
                  onClick={() => applyPreset(preset)}
                >
                  <div className="a-preset-name">{preset.name}</div>
                  <div className="a-preset-endpoint">{preset.endpoint}</div>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="a-row">
          <div>
            <div className="a-row__label">API Key</div>
            <div className="a-row__desc">只存在浏览器本地，不上传任何服务器</div>
          </div>
          <div className="a-row__control">
            <div className="a-input-shell">
              <input
                className="control mono"
                type={keyVisible ? "text" : "password"}
                aria-label="API Key"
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

        <div className="a-row">
          <div>
            <div className="a-row__label">Endpoint</div>
            <div className="a-row__desc">仅允许扩展清单内的域名</div>
          </div>
          <div className="a-row__control">
            <input
              className="control mono"
              type="url"
              aria-label="LLM Endpoint"
              spellCheck={false}
              value={draft.apiEndpoint}
              placeholder="https://api.openai.com/v1/chat/completions"
              onChange={(event) => {
                update({ apiEndpoint: event.target.value });
              }}
            />
          </div>
        </div>

        <div className="a-row">
          <div>
            <div className="a-row__label">模型</div>
            <div className="a-row__desc">输入名称或从建议中选择</div>
          </div>
          <div className="a-row__control">
            <input
              className="control mono"
              type="text"
              aria-label="模型"
              list="variant-a-models"
              spellCheck={false}
              value={draft.model}
              placeholder="gpt-4o-mini"
              onChange={(event) => update({ model: event.target.value })}
            />
            <datalist id="variant-a-models">
              {MODEL_SUGGESTIONS.map((model) => (
                <option value={model} key={model} />
              ))}
            </datalist>
          </div>
        </div>

        <div className="a-row">
          <div>
            <div className="a-row__label">连接测试</div>
            <div className="a-row__desc">保存前先确认配置可用</div>
          </div>
          <div className="a-row__control">
            <button
              type="button"
              className="btn"
              disabled={testState === "testing"}
              onClick={() => runTest(draft.apiEndpoint)}
            >
              {testState === "testing" ? "测试中…" : "测试连接"}
            </button>
            <div className="a-test-line" aria-live="polite">
              {testMessage ? (
                <span className="a-test-text" data-state={testState}>{testMessage}</span>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      <section className="opt-a__section" aria-label="站点黑名单">
        <div className="opt-a__section-head">
          <h2>站点黑名单</h2>
          <span className="hint">这些站点不插入英文替换词</span>
        </div>

        <div className="a-row">
          <div>
            <div className="a-row__label">域名列表</div>
            <div className="a-row__desc">回车添加，点 × 移除</div>
          </div>
          <div className="a-row__control">
            <DomainTagInput
              domains={draft.domainBlacklist}
              onChange={(domainBlacklist) => update({ domainBlacklist })}
              inputId="variant-a-domains"
            />
          </div>
        </div>
      </section>

      <div className="opt-a__footer">
        <span className="a-save-status" data-state={status.state} role="status">{status.text}</span>
        <div className="opt-a__footer-actions">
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

Object.assign(window, { VariantA });
