import type { ReplacementController } from "./replacement-controller";
import { collectSelectionTextNodes, getActiveRange } from "./selection-collector";

export type GetActiveRangeFn = typeof getActiveRange;
export type CollectSelectionTextNodesFn = typeof collectSelectionTextNodes;

export interface SelectionTriggerOptions {
  controller: ReplacementController;
  pageRoot: HTMLElement;
  getPageUrl?: () => string;
  getActiveRange?: GetActiveRangeFn;
  collectSelectionTextNodes?: CollectSelectionTextNodesFn;
}

/**
 * Alt+A 选区触发状态机：
 * - 有新框选：记忆选区涉及的段落容器，已替换的先还原（按原文采集，缓存可命中），整组换词。
 * - 无新框选：记忆区域内切换——任一容器已替换则整组还原，否则整组重新换词。
 * - 无框选且无有效记忆（容器已从页面移除视为失效）：不生效。
 */
export function createSelectionTrigger(options: SelectionTriggerOptions): () => Promise<void> {
  const controller: ReplacementController = options.controller;
  const pageRoot: HTMLElement = options.pageRoot;
  const getPageUrl: () => string = options.getPageUrl ?? (() => window.location.href);
  const getRange: GetActiveRangeFn = options.getActiveRange ?? getActiveRange;
  const collectNodes: CollectSelectionTextNodesFn =
    options.collectSelectionTextNodes ?? collectSelectionTextNodes;

  // 框选记忆：一次框选涉及的段落容器。选区塌陷后靠这组引用做还原/换词切换。
  let activeRegion: HTMLElement[] = [];

  function resolveSelectionContainers(range: Range): HTMLElement[] {
    const containers: HTMLElement[] = [];

    for (const node of collectNodes(pageRoot, range)) {
      const container: HTMLElement | null = node.parentElement;

      if (container && !containers.includes(container)) {
        containers.push(container);
      }
    }

    return containers;
  }

  return async (): Promise<void> => {
    const range: Range | null = getRange();

    if (range) {
      const containers: HTMLElement[] = resolveSelectionContainers(range);

      if (containers.length === 0) {
        return;
      }

      activeRegion = containers;

      if (controller.regionHasReplacement(activeRegion)) {
        controller.restoreRegion(activeRegion);
      }

      await controller.scanAndReplace(activeRegion, getPageUrl());

      return;
    }

    const remembered: HTMLElement[] = activeRegion.filter(
      (container: HTMLElement) => container.isConnected,
    );

    if (remembered.length === 0) {
      return;
    }

    activeRegion = remembered;

    if (controller.regionHasReplacement(activeRegion)) {
      controller.restoreRegion(activeRegion);

      return;
    }

    await controller.scanAndReplace(activeRegion, getPageUrl());
  };
}
