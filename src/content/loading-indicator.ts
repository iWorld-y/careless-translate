/** 正在替换的段落旁的旋转加载圈：每个被处理的段落容器内联一个，完成后移除。 */

const SPINNER_CLASS_NAME: string = "careless-translate-spinner";
const STYLE_ELEMENT_ID: string = "careless-translate-spinner-style";

const SPINNER_CSS: string = `
.${SPINNER_CLASS_NAME} {
  display: inline-block;
  width: 1em;
  height: 1em;
  margin-left: 0.4em;
  vertical-align: -0.12em;
  border: 2px solid currentColor;
  border-right-color: transparent;
  border-radius: 50%;
  opacity: 0.55;
  animation: careless-translate-spin 0.8s linear infinite;
  box-sizing: border-box;
}
@keyframes careless-translate-spin {
  to { transform: rotate(360deg); }
}
@media (prefers-reduced-motion: reduce) {
  .${SPINNER_CLASS_NAME} { animation-duration: 2.4s; }
}
`;

function ensureStyleElement(): void {
  if (document.getElementById(STYLE_ELEMENT_ID)) {
    return;
  }

  const styleElement: HTMLStyleElement = document.createElement("style");

  styleElement.id = STYLE_ELEMENT_ID;
  styleElement.textContent = SPINNER_CSS;

  document.head.append(styleElement);
}

/** 在段落容器末尾追加加载圈，返回移除函数。容器尾部为 fragment 宿主时挂在宿主之后。 */
export function attachLoadingSpinner(container: HTMLElement): () => void {
  ensureStyleElement();

  const spinner: HTMLElement = document.createElement("span");

  spinner.className = SPINNER_CLASS_NAME;
  spinner.setAttribute("aria-label", "正在替换词汇");

  const anchor: Element = container.querySelector(`[data-careless-fragment]`)?.parentElement === container
    ? container.querySelector(`[data-careless-fragment]`)!
    : container.lastElementChild ?? container;

  if (anchor === container || anchor.parentElement !== container) {
    container.append(spinner);
  } else {
    anchor.insertAdjacentElement("afterend", spinner);
  }

  return () => {
    spinner.remove();
  };
}
