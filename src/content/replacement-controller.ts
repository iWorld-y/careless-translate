import { loadSettings } from "../config/storage";
import { attachLoadingSpinner } from "./loading-indicator";
import { buildParagraphs, type ParagraphDescriptor } from "./paragraph-builder";
import { applyReplacementPlan, hasManagedReplacement } from "./replacement-engine";
import { restoreAll } from "./restore-manager";
import { getEligibleTextNodes } from "./text-node-scanner";
import {
  createReplacementRequestMessage,
  type ReplacementRequestSource,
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
  /** 对扫描范围内的段落发起换词；返回实际应用了替换的段落容器（换词失败或无替换项的不含在内）。 */
  scanAndReplace(scope: ReplacementScanScope, pageUrl: string): Promise<HTMLElement[]>;
  /** 对给定段落发起重显请求：只回缓存不发模型，返回重新应用了替换结果的段落容器。 */
  reshowRegion(containers: HTMLElement[], pageUrl: string): Promise<HTMLElement[]>;
  restoreRegion(containers: HTMLElement[]): void;
  regionHasReplacement(containers: HTMLElement[]): boolean;
}

export type ReplacementScanScope = ParentNode | HTMLElement[];

interface ReplacementRequestPayload {
  pageUrl: string;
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
  let responseVersion: number = 0;
  let pendingIndicatorRemovers: Array<() => void> = [];

  async function scanAndReplace(scope: ReplacementScanScope, pageUrl: string): Promise<HTMLElement[]> {
    if (isScanInFlight) {
      return [];
    }

    const requestVersion: number = responseVersion;
    const settings = await loadSettingsFn();

    if (!settings.enabled || requestVersion !== responseVersion) {
      return [];
    }

    const paragraphs: ParagraphDescriptor[] = collectParagraphs(scope, collectTextNodes);

    if (paragraphs.length === 0) {
      return [];
    }

    isScanInFlight = true;
    const removeSpinners: Array<() => void> = paragraphs.map((paragraph: ParagraphDescriptor) =>
      attachLoadingSpinner(paragraph.container),
    );
    pendingIndicatorRemovers = removeSpinners;
    const appliedContainers: HTMLElement[] = [];

    try {
      const payload: ReplacementRequestPayload = {
        pageUrl,
        model: settings.model,
        paragraphs: paragraphs.map((paragraph: ParagraphDescriptor) => ({
          paragraphId: paragraph.paragraphId,
          text: paragraph.text,
        })),
      };
      const response = (await sendMessage(
        createReplacementRequestMessage(payload),
      )) as ReplacementResponse;

      if (requestVersion !== responseVersion) {
        return [];
      }

      if (response?.error) {
        console.warn("[Careless Translate] 替换请求失败：", response.error);
        return [];
      }

      for (const paragraph of paragraphs) {
        const paragraphResult = response.paragraphs.find(
          (item) => item.paragraphId === paragraph.paragraphId,
        );

        if (!paragraphResult || paragraphResult.replacements.length === 0) {
          continue;
        }

        applyReplacementPlan(paragraph.container, paragraphResult.replacements, paragraph.paragraphId);
        appliedContainers.push(paragraph.container);
      }
    } finally {
      isScanInFlight = false;
      pendingIndicatorRemovers = [];
      for (const removeSpinner of removeSpinners) {
        removeSpinner();
      }
    }

    return appliedContainers;
  }

  async function reshowRegion(containers: HTMLElement[], pageUrl: string): Promise<HTMLElement[]> {
    const requestVersion: number = responseVersion;
    const settings = await loadSettingsFn();

    if (!settings.enabled || containers.length === 0 || requestVersion !== responseVersion) {
      return [];
    }

    // 重显前提是容器处于原文态（全复原后）：collectParagraphs 会跳过仍处于替换态的容器。
    const paragraphs: ParagraphDescriptor[] = collectParagraphs(containers, collectTextNodes);

    if (paragraphs.length === 0) {
      return [];
    }

    isScanInFlight = true;

    try {
      const payload: ReplacementRequestPayload & { source?: ReplacementRequestSource } = {
        pageUrl,
        model: settings.model,
        source: "reshow",
        paragraphs: paragraphs.map((paragraph: ParagraphDescriptor) => ({
          paragraphId: paragraph.paragraphId,
          text: paragraph.text,
        })),
      };
      const response = (await sendMessage(
        createReplacementRequestMessage(payload),
      )) as ReplacementResponse;

      if (requestVersion !== responseVersion) {
        return [];
      }

      if (response?.error) {
        console.warn("[Careless Translate] 重显请求失败：", response.error);
        return [];
      }

      const appliedContainers: HTMLElement[] = [];

      for (const paragraph of paragraphs) {
        const paragraphResult = response.paragraphs.find(
          (item) => item.paragraphId === paragraph.paragraphId,
        );

        if (!paragraphResult || paragraphResult.replacements.length === 0) {
          continue;
        }

        applyReplacementPlan(paragraph.container, paragraphResult.replacements, paragraph.paragraphId);
        appliedContainers.push(paragraph.container);
      }

      return appliedContainers;
    } finally {
      isScanInFlight = false;
    }
  }

  return {
    scanAndReplace,
    reshowRegion,
    restoreRegion(containers: HTMLElement[]): void {
      // 还原立即使旧响应失效，避免请求返回后重新插入换词内容。
      responseVersion += 1;
      for (const removeIndicator of pendingIndicatorRemovers) {
        removeIndicator();
      }
      pendingIndicatorRemovers = [];

      for (const container of containers) {
        restore(container);
      }
    },
    regionHasReplacement(containers: HTMLElement[]): boolean {
      return containers.some((container: HTMLElement) => hasManaged(container));
    },
  };
}
