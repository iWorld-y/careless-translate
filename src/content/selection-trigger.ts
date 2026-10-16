import type { ReplacementController } from "./replacement-controller";
import { PARAGRAPH_HOST_SELECTORS, resolveParagraphContainer } from "./paragraph-builder";
import { FRAGMENT_ATTRIBUTE } from "./replacement-engine";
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

export interface SelectionTrigger {
  toggle(): Promise<void>;
  replaceDynamicContent(nodes: HTMLElement[]): Promise<void>;
  setPageMode(mode: "original" | "mixed"): Promise<void>;
}

/** 在累计段落范围内交替显示换词和原文，并协调动态内容的换词。 */
export function createSelectionTrigger(options: SelectionTriggerOptions): SelectionTrigger {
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

  const remembered: Set<HTMLElement> = new Set();
  let isMixed: boolean = false;
  let displayVersion: number = 0;
  let pendingWork: Promise<void> = Promise.resolve();

  function isCurrent(version: number): boolean {
    return isMixed && version === displayVersion;
  }

  function enqueue(version: number, action: () => Promise<void>): Promise<void> {
    const run = async (): Promise<void> => {
      if (isCurrent(version)) {
        await action();
      }
    };

    pendingWork = pendingWork.then(run, run);
    return pendingWork;
  }

  function forgetMisses(containers: HTMLElement[], applied: HTMLElement[]): void {
    for (const container of containers) {
      if (!applied.includes(container)) {
        remembered.delete(container);
      }
    }
  }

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

  async function toggle(): Promise<void> {
    const previousSize: number = remembered.size;
    for (const container of remembered) {
      if (!container.isConnected) {
        remembered.delete(container);
      }
    }

    if (previousSize > 0 && remembered.size === 0) {
      isMixed = false;
      displayVersion += 1;
      controller.restoreRegion([]);
    }

    if (isMixed) {
      isMixed = false;
      displayVersion += 1;
      controller.restoreRegion([...remembered]);
      return;
    }

    const range: Range | null = getRange();
    const selected: HTMLElement[] = range ? resolveSelectionContainers(range) : [];

    if (selected.length === 0 && remembered.size === 0) {
      return;
    }

    for (const container of selected) {
      remembered.add(container);
    }

    isMixed = true;
    const version: number = ++displayVersion;

    await enqueue(version, async (): Promise<void> => {
      const cached: HTMLElement[] = [...remembered].filter((container: HTMLElement) =>
        !selected.includes(container) && !controller.regionHasReplacement([container]),
      );

      if (cached.length > 0) {
        const applied: HTMLElement[] = await reshowParagraphs(cached, getPageUrl());

        if (!isCurrent(version)) {
          return;
        }

        forgetMisses(cached, applied);
      }

      const fresh: HTMLElement[] = selected.filter((container: HTMLElement) =>
        !controller.regionHasReplacement([container]),
      );

      if (fresh.length > 0) {
        const applied: HTMLElement[] = await controller.scanAndReplace(fresh, getPageUrl());

        if (isCurrent(version)) {
          forgetMisses(fresh, applied);
        }
      }
    });
  }

  async function replaceDynamicContent(nodes: HTMLElement[]): Promise<void> {
    const version: number = displayVersion;

    await enqueue(version, async (): Promise<void> => {
      for (const node of nodes) {
        if (!isCurrent(version)) {
          return;
        }

        if (!node.isConnected || controller.regionHasReplacement([node])) {
          continue;
        }

        const applied: HTMLElement[] = await controller.scanAndReplace(node, getPageUrl());

        if (isCurrent(version)) {
          for (const container of applied) {
            remembered.add(container);
          }
        }
      }
    });
  }

  async function setPageMode(mode: "original" | "mixed"): Promise<void> {
    isMixed = mode === "mixed";
    const version: number = ++displayVersion;

    if (!isMixed) {
      controller.restoreRegion([pageRoot]);
      return;
    }

    // 整页模式也接管已存在的换词片段，避免跳过它们后漏记还原范围。
    for (const fragment of pageRoot.querySelectorAll<HTMLElement>(`[${FRAGMENT_ATTRIBUTE}]`)) {
      const container: HTMLElement | null =
        fragment.closest<HTMLElement>(PARAGRAPH_HOST_SELECTORS) ?? fragment.parentElement;
      if (container) {
        remembered.add(container);
      }
    }

    await enqueue(version, async (): Promise<void> => {
      const applied: HTMLElement[] = await controller.scanAndReplace(pageRoot, getPageUrl());
      if (isCurrent(version)) {
        for (const container of applied) {
          remembered.add(container);
        }
      }
    });
  }

  return { toggle, replaceDynamicContent, setPageMode };
}
