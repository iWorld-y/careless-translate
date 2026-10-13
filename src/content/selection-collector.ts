import { getEligibleTextNodes } from "./text-node-scanner";

/** 选取区的首个 Range；无选区或选区塌陷（无实际范围）时返回 null。 */
export function getActiveRange(): Range | null {
  const selection: Selection | null = window.getSelection();

  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
    return null;
  }

  return selection.getRangeAt(0);
}

/**
 * 收集与选区相交的 eligible 文本节点：复用整页扫描的过滤规则，
 * 再按 Range 相交性收窄。选区只覆盖段落一部分时，该段落全部文本节点仍被采集（整段处理）。
 */
export function collectSelectionTextNodes(pageRoot: HTMLElement, range: Range): Text[] {
  return getEligibleTextNodes(pageRoot).filter((node: Text) => range.intersectsNode(node));
}
