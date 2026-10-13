import { useState } from "react";

/** 清洗用户输入的域名：小写化、剥协议前缀与路径/端口后缀。 */
export function normalizeDomain(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^[a-z][a-z0-9+.-]*:\/\//, "")
    .replace(/\/.*$/, "");
}

interface DomainTagInputProps {
  domains: string[];
  onChange: (nextDomains: string[]) => void;
  inputId?: string;
  ariaLabel?: string;
}

export function DomainTagInput({
  domains,
  onChange,
  inputId,
  ariaLabel = "域名黑名单输入",
}: DomainTagInputProps) {
  const [pending, setPending] = useState<string>("");

  function commit(rawValue: string): void {
    const cleaned: string = normalizeDomain(rawValue);

    if (!cleaned || domains.includes(cleaned)) {
      setPending("");
      return;
    }

    onChange([...domains, cleaned]);
    setPending("");
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>): void {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      commit(pending);
      return;
    }

    if (event.key === "Backspace" && pending === "" && domains.length > 0) {
      onChange(domains.slice(0, -1));
    }
  }

  return (
    <div className="domain-tags" data-testid="domain-tag-input">
      {domains.map((domain: string) => (
        <span className="domain-tag" key={domain}>
          {domain}
          <button
            aria-label={`移除 ${domain}`}
            className="domain-tag__remove"
            onClick={() => {
              onChange(domains.filter((item: string) => item !== domain));
            }}
            type="button"
          >
            ×
          </button>
        </span>
      ))}
      <input
        aria-label={ariaLabel}
        className="domain-tags__input"
        id={inputId}
        onBlur={() => {
          commit(pending);
        }}
        onChange={(event) => {
          setPending(event.target.value);
        }}
        onKeyDown={handleKeyDown}
        placeholder={domains.length === 0 ? "输入域名后回车，如 example.com" : "添加域名…"}
        spellCheck={false}
        type="text"
        value={pending}
      />
    </div>
  );
}
