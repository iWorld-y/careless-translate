/* data.jsx — 两方向共享的设置状态机、预设数据与小组件。
 * 状态机沿用现有 options 页的草稿/保存语义：draft 可改，保存后 snapshot 落地，取消回滚。 */

const { useState, useRef, useCallback } = React;

/* 服务商预设：endpoint 必须在 wxt.config.ts 的 host_permissions 白名单内。 */
const PROVIDER_PRESETS = [
  { id: "openai", name: "OpenAI", endpoint: "https://api.openai.com/v1/chat/completions", model: "gpt-4o-mini" },
  { id: "longcat", name: "LongCat", endpoint: "https://api.longcat.chat/openai/v1/chat/completions", model: "LongCat-Flash" },
];

const MODEL_SUGGESTIONS = ["gpt-4o-mini", "gpt-4o", "claude-3-7-sonnet", "gemini-2.5-pro"];

const INITIAL_SETTINGS = {
  apiKey: "sk-proj-8xQ2fT9mLwR4vB7nKd3p",
  apiEndpoint: "https://api.openai.com/v1/chat/completions",
  model: "gpt-4o-mini",
  domainBlacklist: ["github.com", "mail.google.com", "arxiv.org"],
};

function cloneSettings(settings) {
  return { ...settings, domainBlacklist: [...settings.domainBlacklist] };
}

function areSettingsEqual(left, right) {
  return (
    left.apiKey === right.apiKey &&
    left.apiEndpoint === right.apiEndpoint &&
    left.model === right.model &&
    left.domainBlacklist.length === right.domainBlacklist.length &&
    left.domainBlacklist.every((value, index) => value === right.domainBlacklist[index])
  );
}

/* 连接测试（原型内模拟）：真实实现走 background 消息调一次最小补全请求。 */
const TEST_RESULTS = {
  ok: { state: "ok", text: "连接成功 · 模型可用" },
  "bad-key": { state: "err", text: "401 · API Key 无效或没有权限" },
  "bad-endpoint": { state: "err", text: "请求失败 · Endpoint 不在允许列表" },
};

function useSettingsState() {
  const [saved, setSaved] = useState(() => cloneSettings(INITIAL_SETTINGS));
  const [draft, setDraft] = useState(() => cloneSettings(INITIAL_SETTINGS));
  const [saveState, setSaveState] = useState("saved"); // idle | saving | saved | error
  const dirty = !areSettingsEqual(saved, draft);

  const update = useCallback((partial) => {
    setSaveState((current) => (current === "saving" ? current : "idle"));
    setDraft((current) => ({ ...current, ...partial }));
  }, []);

  const draftRef = useRef(draft);
  draftRef.current = draft;
  const savedRef = useRef(saved);
  savedRef.current = saved;

  const save = useCallback(() => {
    setSaveState("saving");
    setTimeout(() => {
      setSaved(cloneSettings(draftRef.current));
      setSaveState("saved");
    }, 700);
  }, []);

  const discard = useCallback(() => {
    setDraft(cloneSettings(savedRef.current));
    setSaveState("idle");
  }, []);

  return { saved, draft, dirty, saveState, update, save, discard };
}

function useConnectionTest() {
  const [testState, setTestState] = useState("idle"); // idle | testing | ok | err
  const [testMessage, setTestMessage] = useState("");
  const timerRef = useRef(null);

  const runTest = useCallback((endpoint) => {
    clearTimeout(timerRef.current);
    setTestState("testing");
    setTestMessage("正在连接…");
    timerRef.current = setTimeout(() => {
      const known = PROVIDER_PRESETS.some((preset) => preset.endpoint === endpoint);
      if (!known) {
        const result = TEST_RESULTS["bad-endpoint"];
        setTestState(result.state);
        setTestMessage(result.text);
        return;
      }
      const result = TEST_RESULTS.ok;
      setTestState(result.state);
      setTestMessage(result.text);
    }, 900);
  }, []);

  return { testState, testMessage, runTest };
}

/* 域名标签输入：回车/逗号添加，Backspace 删除末尾，点 × 移除。 */
function DomainTagInput({ domains, onChange, inputId }) {
  const [pending, setPending] = useState("");

  function commit(value) {
    const cleaned = value.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
    if (!cleaned || domains.includes(cleaned)) {
      setPending("");
      return;
    }
    onChange([...domains, cleaned]);
    setPending("");
  }

  function handleKeyDown(event) {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      commit(pending);
    }
    if (event.key === "Backspace" && pending === "" && domains.length > 0) {
      onChange(domains.slice(0, -1));
    }
  }

  return (
    <div className="domain-tags" id={inputId}>
      {domains.map((domain) => (
        <span className="domain-tag" key={domain}>
          {domain}
          <button
            type="button"
            aria-label={`移除 ${domain}`}
            className="domain-tag__remove"
            onClick={() => onChange(domains.filter((item) => item !== domain))}
          >
            ×
          </button>
        </span>
      ))}
      <input
        type="text"
        className="domain-tags__input"
        placeholder={domains.length === 0 ? "输入域名后回车，如 example.com" : "添加域名…"}
        value={pending}
        spellCheck={false}
        onChange={(event) => setPending(event.target.value)}
        onKeyDown={handleKeyDown}
        onBlur={() => commit(pending)}
      />
    </div>
  );
}

Object.assign(window, {
  PROVIDER_PRESETS,
  MODEL_SUGGESTIONS,
  INITIAL_SETTINGS,
  cloneSettings,
  areSettingsEqual,
  useSettingsState,
  useConnectionTest,
  DomainTagInput,
});
