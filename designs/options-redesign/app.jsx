/* app.jsx — 顶层编排：方案切换 + 共享状态注入。
 * 两个方向共用同一份 settings 状态机实例，切换时不丢已填内容。
 * 方案切换按钮在 HTML 壳的 .variant-nav 里，这里把点击转回 React 状态。 */

const { useState, useEffect } = React;

const VARIANT_NOTES = {
  a: "方向 A — 行式设置单：chrome://settings 的信息密度，左标签右控件，一屏看全所有设置项，适合「设置完就走」。",
  b: "方向 B — 分组卡片：保留卡片分组节奏（与 popup 一致），Endpoint 与模型并排压缩高度，连接测试内联在卡片内，未来加分组更从容。",
};

(function () {
  let setVariantGlobal = null;

  window.__setVariant = function (next) {
    if (setVariantGlobal) {
      setVariantGlobal(next);
    }
  };

  function Root() {
    const [variant, setVariant] = useState("a");
    setVariantGlobal = setVariant;

    const settings = useSettingsState();
    const test = useConnectionTest();

    useEffect(() => {
      document.querySelectorAll(".variant-nav button[data-variant]").forEach((button) => {
        button.setAttribute("aria-pressed", button.dataset.variant === variant ? "true" : "false");
      });
      const note = document.getElementById("variantNote");
      if (note) {
        note.textContent = VARIANT_NOTES[variant];
      }
    }, [variant]);

    return variant === "a" ? (
      <VariantA state={settings} test={test} />
    ) : (
      <VariantB state={settings} test={test} />
    );
  }

  document.querySelectorAll(".variant-nav button[data-variant]").forEach((button) => {
    button.addEventListener("click", () => {
      window.__setVariant(button.dataset.variant);
    });
  });

  ReactDOM.createRoot(document.getElementById("stage")).render(<Root />);
})();
