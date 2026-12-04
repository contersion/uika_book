/**
 * 固定行高虚拟列表的窗口计算（纯函数，便于单测）。
 * step = 行高 + 行间距；列表总高 = total * step - gap。
 */

export interface VirtualRange {
  start: number;
  end: number;
}

export function computeVirtualRange(
  scrollTop: number,
  viewportHeight: number,
  total: number,
  step: number,
  overscan: number,
): VirtualRange {
  if (total <= 0 || step <= 0) {
    return { start: 0, end: 0 };
  }

  const first = Math.floor(Math.max(scrollTop, 0) / step);
  const visibleCount = Math.ceil(Math.max(viewportHeight, 0) / step) + 1;
  const end = Math.min(total, Math.max(0, first + visibleCount + overscan));
  const start = Math.min(end, Math.max(0, first - overscan));

  return { start, end };
}

/** 让第 index 项在容器内垂直居中所需的 scrollTop。 */
export function computeCenteredScrollTop(index: number, step: number, itemHeight: number, viewportHeight: number) {
  return Math.max(0, index * step - (viewportHeight - itemHeight) / 2);
}
