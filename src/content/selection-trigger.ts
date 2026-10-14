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
}

/**
 * Alt+A 选区触发状态机（统一状态翻转键）：
 * - 有新框选：把选区解析到段落容器组并更新记忆，已替换则整组还原，未替换则整组换词。
 * - 无新框选：记忆区域（容器已从页面移除视为失效）按当前状态切换，语义相同。
 * - 空段落组（选区落在不可替换区域）：不动作。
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
      // 与整页扫描口径一致：解析到段落容器而非文本节点的直接父元素，
      // 保证替换后重新框选（含 token 内部）仍命中同一容器，还原判定可达。
      const container: HTMLElement | null = resolveParagraphContainer(node);

      if (container && !containers.includes(container)) {
        containers.push(container);
      }
    }

    return containers;
  }

  function rememberRegion(containers: HTMLElement[]): void {
    activeRegion = containers;
  }

  return async (): Promise<void> => {
    const range: Range | null = getRange();

    if (range) {
      const containers: HTMLElement[] = resolveSelectionContainers(range);

      if (containers.length === 0) {
        return;
      }

      rememberRegion(containers);
    }

    if (activeRegion.length === 0) {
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
