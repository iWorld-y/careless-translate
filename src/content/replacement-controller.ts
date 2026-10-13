import { loadSettings } from "../config/storage";
import type { DifficultyLevel, DensityLevel } from "../domain/types";
import { attachLoadingSpinner } from "./loading-indicator";
import { buildParagraphs, type ParagraphDescriptor } from "./paragraph-builder";
import { applyReplacementPlan, hasManagedReplacement } from "./replacement-engine";
import { restoreAll } from "./restore-manager";
import { getEligibleTextNodes } from "./text-node-scanner";
import {
  createReplacementRequestMessage,
  type ReplacementResponse,
} from "../shared/message";

export type SendMessageFn = (message: unknown) => Promise<unknown>;
export type LoadSettingsFn = typeof loadSettings;
export type RestoreFn = (root: ParentNode) => number;
export type HasManagedReplacementFn = (root: ParentNode) => boolean;
export type CollectTextNodesFn = (root: ParentNode) => Text[];

export interface ReplacementControllerOptions {
  sendMessage?: SendMessageFn;
  loadSettings?: LoadSettingsFn;
  restore?: RestoreFn;
  hasManagedReplacement?: HasManagedReplacementFn;
  collectTextNodes?: CollectTextNodesFn;
}

export interface ReplacementController {
  /** 对扫描范围内的段落发起换词；范围可以是整页 root 或框选涉及的段落容器列表。 */
  scanAndReplace(scope: ReplacementScanScope, pageUrl: string): Promise<void>;
  restoreRegion(containers: HTMLElement[]): void;
  regionHasReplacement(containers: HTMLElement[]): boolean;
}

export type ReplacementScanScope = ParentNode | HTMLElement[];

interface ReplacementRequestPayload {
  pageUrl: string;
  difficulty: DifficultyLevel;
  density: DensityLevel;
  model: string;
  paragraphs: Array<{ paragraphId: string; text: string }>;
}

function isContainerList(scope: ReplacementScanScope): scope is HTMLElement[] {
  return Array.isArray(scope);
}

function collectParagraphs(
  scope: ReplacementScanScope,
  collectTextNodes: CollectTextNodesFn,
): ParagraphDescriptor[] {
  if (isContainerList(scope)) {
    const textNodes: Text[] = scope.flatMap((container: HTMLElement) => collectTextNodes(container));

    return buildParagraphs(textNodes).filter(
      (paragraph: ParagraphDescriptor) => !hasManagedReplacement(paragraph.container),
    );
  }

  const textNodes: Text[] = collectTextNodes(scope);

  return buildParagraphs(textNodes).filter(
    (paragraph: ParagraphDescriptor) => !hasManagedReplacement(paragraph.container),
  );
}

/** 同页防重入：上一次替换还没回来时忽略新的触发。 */
let isScanInFlight: boolean = false;

export function createReplacementController(
  options: ReplacementControllerOptions = {},
): ReplacementController {
  const sendMessage: SendMessageFn =
    options.sendMessage ?? ((message: unknown) => chrome.runtime.sendMessage(message));
  const loadSettingsFn: LoadSettingsFn = options.loadSettings ?? loadSettings;
  const restore: RestoreFn = options.restore ?? restoreAll;
  const hasManaged: HasManagedReplacementFn = options.hasManagedReplacement ?? hasManagedReplacement;
  const collectTextNodes: CollectTextNodesFn = options.collectTextNodes ?? getEligibleTextNodes;

  async function scanAndReplace(scope: ReplacementScanScope, pageUrl: string): Promise<void> {
    if (isScanInFlight) {
      return;
    }

    const settings = await loadSettingsFn();

    if (!settings.enabled) {
      return;
    }

    const paragraphs: ParagraphDescriptor[] = collectParagraphs(scope, collectTextNodes);

    if (paragraphs.length === 0) {
      return;
    }

    isScanInFlight = true;
    const removeSpinners: Array<() => void> = paragraphs.map((paragraph: ParagraphDescriptor) =>
      attachLoadingSpinner(paragraph.container),
    );

    try {
      const payload: ReplacementRequestPayload = {
        pageUrl,
        difficulty: settings.difficulty,
        density: settings.density,
        model: settings.model,
        paragraphs: paragraphs.map((paragraph: ParagraphDescriptor) => ({
          paragraphId: paragraph.paragraphId,
          text: paragraph.text,
        })),
      };
      const response = (await sendMessage(
        createReplacementRequestMessage(payload),
      )) as ReplacementResponse;

      if (response?.error) {
        console.warn("[Careless Translate] 替换请求失败：", response.error);
        return;
      }

      for (const paragraph of paragraphs) {
        const paragraphResult = response.paragraphs.find(
          (item) => item.paragraphId === paragraph.paragraphId,
        );

        if (!paragraphResult || paragraphResult.replacements.length === 0) {
          continue;
        }

        applyReplacementPlan(paragraph.container, paragraphResult.replacements, paragraph.paragraphId);
      }
    } finally {
      isScanInFlight = false;
      for (const removeSpinner of removeSpinners) {
        removeSpinner();
      }
    }
  }

  return {
    scanAndReplace,
    restoreRegion(containers: HTMLElement[]): void {
      for (const container of containers) {
        restore(container);
      }
    },
    regionHasReplacement(containers: HTMLElement[]): boolean {
      return containers.some((container: HTMLElement) => hasManaged(container));
    },
  };
}
