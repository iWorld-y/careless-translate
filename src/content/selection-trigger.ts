import type { ReplacementController } from "./replacement-controller";
import { resolveParagraphContainer } from "./paragraph-builder";
import { collectSelectionTextNodes, getActiveRange } from "./selection-collector";

export type GetActiveRangeFn = typeof getActiveRange;
export type CollectSelectionTextNodesFn = typeof collectSelectionTextNodes;

export interface SelectionTriggerOptions {
  controller: ReplacementController;
  pageRoot: HTMLElement;
  getPageUrl?: () => string;
  getActiveRange?: GetActiveRangeFn;
  collectSelectionTextNodes?: CollectSelectionTextNodesFn;
  /** 重显请求：向后台发起只回缓存的重显，返回命中的段落替换结果。 */
  reshowParagraphs?: (containers: HTMLElement[], pageUrl: string) => Promise<HTMLElement[]>;
}

/**
 * Alt+A 选区触发状态机（累积式切换）：
 * - 有新框选：选区内原文段落换词并加入累积集合，已换词段落整组还原并移出集合。
 * - 无新框选且处于换词相位：全部累积段落复原，转入可重显集合。
 * - 无新框选且处于原文相位：可重显段落从缓存重显，未命中静默跳过。
 * - 空选区组（选区落在不可替换区域）不动作。
 */
export function createSelectionTrigger(options: SelectionTriggerOptions): () => Promise<void> {
  const controller: ReplacementController = options.controller;
  const pageRoot: HTMLElement = options.pageRoot;
  const getPageUrl: () => string = options.getPageUrl ?? (() => window.location.href);
  const getRange: GetActiveRangeFn = options.getActiveRange ?? getActiveRange;
  const collectNodes: CollectSelectionTextNodesFn =
    options.collectSelectionTextNodes ?? collectSelectionTextNodes;
  const reshowParagraphs: (
    containers: HTMLElement[],
    pageUrl: string,
  ) => Promise<HTMLElement[]> =
    options.reshowParagraphs ??
    (async (containers: HTMLElement[], pageUrl: string): Promise<HTMLElement[]> =>
      controller.reshowRegion(containers, pageUrl));

  // 累积换词段落：当前处于换词状态、由框选逐段累积而来。
  let replaceSet: HTMLElement[] = [];
  // 可重显段落：最近一次全部复原的段落，按键后从缓存重显。
  let reshowSet: HTMLElement[] = [];
  // 无新框选时的按键相位：replaced 表示复原，original 表示重显。
  let phase: "replaced" | "original" = "replaced";

  function resolveSelectionContainers(range: Range): HTMLElement[] {
    const containers: HTMLElement[] = [];

    for (const node of collectNodes(pageRoot, range)) {
      // 与整页扫描口径一致：解析到段落容器而非文本节点的直接父元素，
      // 保证替换后重新框选（含 token 内部）仍命中同一容器，还原判定可达。
      const container: HTMLElement | null = resolveParagraphContainer(node);

      if (container && !containers.includes(container)) {
        containers.push(container);
      }
    }

    return containers;
  }

  /** 选区分流：原文段换词入集合，已换词段整组还原出集合。 */
  async function handleNewSelection(containers: HTMLElement[]): Promise<void> {
    const replacedContainers: HTMLElement[] = containers.filter((container: HTMLElement) =>
      controller.regionHasReplacement([container]),
    );
    const freshContainers: HTMLElement[] = containers.filter(
      (container: HTMLElement) => !replacedContainers.includes(container),
    );

    if (replacedContainers.length > 0) {
      controller.restoreRegion(replacedContainers);
      replaceSet = replaceSet.filter(
        (container: HTMLElement) => !replacedContainers.includes(container),
      );
    }

    if (freshContainers.length === 0) {
      return;
    }

    const applied: HTMLElement[] = await controller.scanAndReplace(freshContainers, getPageUrl());

    for (const container of applied) {
      if (!replaceSet.includes(container)) {
        replaceSet.push(container);
      }

      const reshowIndex: number = reshowSet.indexOf(container);

      if (reshowIndex >= 0) {
        reshowSet.splice(reshowIndex, 1);
      }
    }
  }

  /** 无新框选：换词相位全部复原并转入可重显集合，原文相位从缓存重显。 */
  async function toggleRememberedRegion(): Promise<void> {
    const connectedReplace: HTMLElement[] = replaceSet.filter(
      (container: HTMLElement) => container.isConnected,
    );

    if (phase === "replaced" && connectedReplace.length > 0) {
      controller.restoreRegion(connectedReplace);
      reshowSet = connectedReplace;
      replaceSet = [];
      phase = "original";

      return;
    }

    const connectedReshow: HTMLElement[] = reshowSet.filter(
      (container: HTMLElement) => container.isConnected,
    );

    if (connectedReshow.length === 0) {
      return;
    }

    const applied: HTMLElement[] = await reshowParagraphs(connectedReshow, getPageUrl());

    reshowSet = reshowSet.filter((container: HTMLElement) => !applied.includes(container));

    for (const container of applied) {
      if (!replaceSet.includes(container)) {
        replaceSet.push(container);
      }
    }

    phase = "replaced";
  }

  return async (): Promise<void> => {
    const range: Range | null = getRange();

    if (range) {
      const containers: HTMLElement[] = resolveSelectionContainers(range);

      if (containers.length > 0) {
        await handleNewSelection(containers);

        return;
      }
    }

    await toggleRememberedRegion();
  };
}
