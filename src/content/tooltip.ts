import { TOKEN_CLASS_NAME } from "./replacement-engine";

const TOOLTIP_HOST_ID: string = "careless-translate-tooltip-host";
let singletonController: TooltipController | null = null;
let mounted: boolean = false;

export interface TooltipController {
  mount(): void;
}

function createTooltipMarkup(shadowRoot: ShadowRoot): HTMLDivElement {
  const style: HTMLStyleElement = document.createElement("style");
  const tooltip: HTMLDivElement = document.createElement("div");

  style.textContent = `
    .tooltip {
      position: fixed;
      z-index: 2147483647;
      display: none;
      max-width: 280px;
      padding: 8px 10px;
      border-radius: 10px;
      background: rgba(22, 27, 34, 0.96);
      color: #f8fafc;
      font: 13px/1.4 Georgia, "Times New Roman", serif;
      box-shadow: 0 10px 30px rgba(15, 23, 42, 0.22);
    }
  `;
  tooltip.className = "tooltip";

  shadowRoot.append(style, tooltip);

  return tooltip;
}

export function ensureTooltip(): TooltipController {
  if (singletonController) {
    return singletonController;
  }

  singletonController = {
    mount(): void {
      if (mounted) {
        return;
      }

      const existingHost: HTMLElement | null = document.getElementById(TOOLTIP_HOST_ID);
      const host: HTMLElement = existingHost ?? document.createElement("div");

      host.id = TOOLTIP_HOST_ID;

      if (!existingHost) {
        document.body.append(host);
      }

      const shadowRoot: ShadowRoot = host.shadowRoot ?? host.attachShadow({ mode: "open" });
      const tooltip: HTMLDivElement = createTooltipMarkup(shadowRoot);

      document.addEventListener("mouseover", (event: MouseEvent) => {
        const target: HTMLElement | null = (event.target as HTMLElement | null)?.closest?.(
          `.${TOKEN_CLASS_NAME}`,
        ) ?? null;

        if (!target) {
          tooltip.style.display = "none";
          return;
        }

        tooltip.textContent = `${target.dataset.cn ?? ""} -> ${target.dataset.en ?? ""}`;
        tooltip.style.display = "block";
        tooltip.style.left = `${event.clientX + 12}px`;
        tooltip.style.top = `${event.clientY + 12}px`;
      });

      document.addEventListener("mouseout", (event: MouseEvent) => {
        const relatedTarget: Node | null = event.relatedTarget as Node | null;

        if (relatedTarget instanceof HTMLElement && relatedTarget.closest(`.${TOKEN_CLASS_NAME}`)) {
          return;
        }

        tooltip.style.display = "none";
      });

      mounted = true;
    },
  };

  return singletonController;
}
