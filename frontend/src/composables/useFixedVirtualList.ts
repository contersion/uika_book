import { computed, onBeforeUnmount, ref, watch } from "vue";
import type { Ref } from "vue";

import { computeCenteredScrollTop, computeVirtualRange } from "../utils/virtual-range";

export interface FixedVirtualListOptions {
  /** 单项渲染高度（px），需与 CSS 中的固定 height 严格一致。 */
  itemHeight: number;
  /** 项间距（px），需与轨道容器的 gap 一致。 */
  gap: number;
  overscan?: number;
}

/**
 * 固定行高虚拟列表。
 * 模板约定：滚动容器绑定 containerRef 与 @scroll="onScroll"；
 * 其内部放一个 display:grid + gap 的轨道元素绑定 :style="trackStyle"，轨道里 v-for visibleItems。
 */
export function useFixedVirtualList<T>(items: Readonly<Ref<readonly T[]>>, options: FixedVirtualListOptions) {
  const step = options.itemHeight + options.gap;
  const overscan = options.overscan ?? 8;
  const containerRef = ref<HTMLElement | null>(null);
  const scrollTop = ref(0);
  const viewportHeight = ref(0);
  let resizeObserver: ResizeObserver | null = null;

  const range = computed(() =>
    computeVirtualRange(
      scrollTop.value,
      // 尚未测量到容器高度时用窗口高度兜底，避免首帧把上万项全部挂载。
      viewportHeight.value || (typeof window === "undefined" ? 800 : window.innerHeight),
      items.value.length,
      step,
      overscan,
    ),
  );

  const visibleItems = computed(() => {
    const { start, end } = range.value;
    return items.value.slice(start, end).map((item, offset) => ({ item, index: start + offset }));
  });

  const trackStyle = computed(() => ({
    paddingTop: `${range.value.start * step}px`,
    paddingBottom: `${Math.max(0, items.value.length - range.value.end) * step}px`,
  }));

  function measure() {
    const element = containerRef.value;
    if (!element) {
      return;
    }
    viewportHeight.value = element.clientHeight;
    scrollTop.value = element.scrollTop;
  }

  function onScroll() {
    const element = containerRef.value;
    if (element) {
      scrollTop.value = element.scrollTop;
    }
  }

  function scrollToIndex(index: number, align: "center" | "start" = "center") {
    const element = containerRef.value;
    if (!element) {
      return;
    }
    measure();
    const targetTop = align === "center"
      ? computeCenteredScrollTop(index, step, options.itemHeight, element.clientHeight)
      : Math.max(0, index * step);
    element.scrollTop = targetTop;
    scrollTop.value = element.scrollTop;
  }

  watch(containerRef, (element, previous) => {
    if (previous && resizeObserver) {
      resizeObserver.unobserve(previous);
    }
    if (!element) {
      return;
    }
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver ??= new ResizeObserver(() => measure());
      resizeObserver.observe(element);
    }
    measure();
  });

  onBeforeUnmount(() => {
    resizeObserver?.disconnect();
    resizeObserver = null;
  });

  return {
    containerRef,
    visibleItems,
    trackStyle,
    onScroll,
    measure,
    scrollToIndex,
  };
}
