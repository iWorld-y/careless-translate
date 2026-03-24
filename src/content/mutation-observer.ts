import { hasManagedReplacement } from "./replacement-engine";

const DEFAULT_BATCH_DELAY_MS: number = 800;

export interface MutationProcessor {
  enqueue(node: Node): void;
  disconnect(): void;
}

function normalizeMutationTarget(node: Node): HTMLElement | null {
  if (node instanceof HTMLElement) {
    return node;
  }

  if (node instanceof Text) {
    return node.parentElement;
  }

  return null;
}

export function createMutationProcessor(
  callback: (nodes: HTMLElement[]) => void,
  delayMs: number = DEFAULT_BATCH_DELAY_MS,
): MutationProcessor {
  const queue: Set<HTMLElement> = new Set();
  let timer: number | null = null;

  function flush(): void {
    const nodes: HTMLElement[] = [...queue];

    queue.clear();
    timer = null;

    if (nodes.length > 0) {
      callback(nodes);
    }
  }

  return {
    enqueue(node: Node): void {
      const target: HTMLElement | null = normalizeMutationTarget(node);

      if (!target || hasManagedReplacement(target)) {
        return;
      }

      queue.add(target);

      if (timer !== null) {
        return;
      }

      timer = window.setTimeout(flush, delayMs);
    },
    disconnect(): void {
      if (timer !== null) {
        window.clearTimeout(timer);
      }

      timer = null;
      queue.clear();
    },
  };
}

export function observeContentMutations(
  root: HTMLElement,
  callback: (nodes: HTMLElement[]) => void,
  delayMs: number = DEFAULT_BATCH_DELAY_MS,
): MutationObserver {
  const processor: MutationProcessor = createMutationProcessor(callback, delayMs);
  const observer: MutationObserver = new MutationObserver((mutations: MutationRecord[]) => {
    for (const mutation of mutations) {
      if (mutation.type === "characterData") {
        processor.enqueue(mutation.target);
      }

      for (const node of mutation.addedNodes) {
        processor.enqueue(node);
      }
    }
  });

  observer.observe(root, {
    childList: true,
    characterData: true,
    subtree: true,
  });

  return observer;
}
