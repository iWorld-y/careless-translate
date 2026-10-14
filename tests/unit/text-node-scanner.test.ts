// @vitest-environment jsdom

import { describe, expect, it } from "vitest";

import { getEligibleTextNodes } from "../../src/content/text-node-scanner";

describe("getEligibleTextNodes", () => {
  it("skips code and input text", () => {
    document.body.innerHTML =
      '<article><p>这里是正文</p><code>const a = 1</code><input value="不要替换" /></article>';

    const nodes = getEligibleTextNodes(document.body);

    expect(nodes).toHaveLength(1);
    expect(nodes[0]?.textContent).toContain("这里是正文");
  });

  it("skips contenteditable text", () => {
    document.body.innerHTML =
      '<article><div contenteditable="true">编辑区</div><p>保留正文</p></article>';

    const nodes = getEligibleTextNodes(document.body);

    expect(nodes).toHaveLength(1);
    expect(nodes[0]?.textContent).toContain("保留正文");
  });

  it("skips hidden text", () => {
    document.body.innerHTML =
      '<article><p hidden>隐藏正文</p><p style="display:none">折叠内容</p><p>可见正文</p></article>';

    const nodes = getEligibleTextNodes(document.body);

    expect(nodes).toHaveLength(1);
    expect(nodes[0]?.textContent).toContain("可见正文");
  });
});
