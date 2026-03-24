// @vitest-environment jsdom

import { describe, expect, it } from "vitest";

import { detectPageRoot } from "../../src/content/page-detector";

describe("detectPageRoot", () => {
  it("prefers article over generic containers", () => {
    document.body.innerHTML =
      '<div id="shell"><div>导航</div><article id="article-root"><p>这里是正文内容</p></article></div>';

    expect(detectPageRoot(document.body)?.id).toBe("article-root");
  });

  it("falls back to the text-densest container", () => {
    document.body.innerHTML =
      '<div id="summary">短句</div><div id="content"><p>这是一段明显更长的正文内容，用来模拟真实文章区域。</p></div>';

    expect(detectPageRoot(document.body)?.id).toBe("content");
  });

  it("avoids selecting the outer page shell when a denser child exists", () => {
    document.body.innerHTML =
      '<div id="shell"><div id="nav">导航导航导航</div><div id="content"><p>这是正文区域，文本密度更高，而且更接近真实文章容器。</p></div></div>';

    expect(detectPageRoot(document.body)?.id).toBe("content");
  });
});
