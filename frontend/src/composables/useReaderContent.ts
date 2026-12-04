import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import type { Ref } from "vue";

import { resolveApiAssetUrl } from "../api/client";
import type { BookChapterContent } from "../types/api";
import {
  buildReaderChapterContentView,
  buildReaderContentBlocks,
  findBlockIndexForOffset,
  getBlockCharLength,
  resolveOffsetInBlock,
  resolveRatioInBlock,
} from "../utils/reader-content";
import type { ReaderChapterContentView, ReaderContentBlock } from "../utils/reader-content";

/**
 * 超长章节（如正则零匹配降级的"全文"单章节）分批渲染的批次大小。
 * 块数不超过该值的章节始终全量挂载。
 */
export const CONTENT_RENDER_BATCH_SIZE = 200;

/** 阅读焦点线：距视口顶部的距离。进度测量与恢复都以此线为准，保证往返一致。 */
export function getReaderFocusLine() {
  if (typeof window === "undefined") {
    return 220;
  }
  return Math.min(window.innerHeight * 0.32, 220);
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function waitForFrame() {
  return new Promise<void>((resolve) => {
    if (typeof window === "undefined") {
      resolve();
      return;
    }
    window.requestAnimationFrame(() => resolve());
  });
}

interface UseReaderContentOptions {
  currentChapter: Readonly<Ref<BookChapterContent | null>>;
  /** 章节内容缺少标题时用于裁剪的兜底标题（目录标题）。 */
  fallbackTitle: Readonly<Ref<string>>;
  contentRef: Readonly<Ref<HTMLElement | null>>;
}

/**
 * 正文分块、分批挂载，以及基于 DOM 块的进度测量/定位。
 *
 * 测量：二分查找焦点线落在哪个块元素上，按块内高度比例换算为该块的原文偏移；
 * 定位：二分查找偏移所在块，确保已挂载后把该块对应位置滚到焦点线。
 * 二者共用焦点线，避免旧版"滚动比例 × 字数"估算在图片、段间距、分批挂载下的漂移。
 */
export function useReaderContent(options: UseReaderContentOptions) {
  const { currentChapter, fallbackTitle, contentRef } = options;

  const contentView = computed<ReaderChapterContentView>(() => {
    if (!currentChapter.value) {
      return { body: "", trimmedPrefixLength: 0 };
    }
    return buildReaderChapterContentView(
      currentChapter.value.content,
      currentChapter.value.chapter_title || fallbackTitle.value,
    );
  });

  const blocks = computed<ReaderContentBlock[]>(() =>
    buildReaderContentBlocks(
      contentView.value.body,
      contentView.value.trimmedPrefixLength,
      (src) => resolveApiAssetUrl(src) ?? src,
    ),
  );

  const canWindow = typeof IntersectionObserver !== "undefined";
  const mountedBlockCount = ref(0);
  const visibleBlocks = computed(() => blocks.value.slice(0, mountedBlockCount.value));
  const hasMoreBlocks = computed(() => mountedBlockCount.value < blocks.value.length);
  const contentSentinelRef = ref<HTMLElement | null>(null);
  let sentinelObserver: IntersectionObserver | null = null;

  // sync：切章后立即重置挂载窗口，保证随后的 scrollToCharOffset 扩展窗口不会被异步 watch 覆盖。
  watch(
    blocks,
    (nextBlocks) => {
      mountedBlockCount.value = canWindow
        ? Math.min(nextBlocks.length, CONTENT_RENDER_BATCH_SIZE)
        : nextBlocks.length;
    },
    { flush: "sync", immediate: true },
  );

  function appendNextBatch() {
    if (!hasMoreBlocks.value) {
      return;
    }
    mountedBlockCount.value = Math.min(
      mountedBlockCount.value + CONTENT_RENDER_BATCH_SIZE,
      blocks.value.length,
    );
  }

  watch(contentSentinelRef, (element, previous) => {
    if (previous && sentinelObserver) {
      sentinelObserver.unobserve(previous);
    }
    if (element && sentinelObserver) {
      sentinelObserver.observe(element);
    }
  });

  onMounted(() => {
    if (!canWindow) {
      return;
    }
    sentinelObserver = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          appendNextBatch();
        }
      },
      { rootMargin: "800px 0px" },
    );
    if (contentSentinelRef.value) {
      sentinelObserver.observe(contentSentinelRef.value);
    }
  });

  onBeforeUnmount(() => {
    sentinelObserver?.disconnect();
    sentinelObserver = null;
  });

  /**
   * 测量焦点线处的原文偏移。
   * 返回 null 表示当前无法测量（DOM 未就绪等），调用方应保留上一次的有效值，不能当作 0。
   */
  function measureViewportCharOffset(): number | null {
    const root = contentRef.value;
    const chapter = currentChapter.value;
    // 已脱离文档的节点（如卸载后）矩形全为 0，测量结果无意义。
    if (!root || !root.isConnected || !chapter || typeof window === "undefined") {
      return null;
    }

    const totalLength = chapter.content.length;
    const blockList = blocks.value;
    // <article> 的子元素与已挂载块一一对应（最后可能多一个哨兵）。
    const count = Math.min(mountedBlockCount.value, blockList.length, root.children.length);
    if (count === 0) {
      return clamp(contentView.value.trimmedPrefixLength, 0, totalLength);
    }

    const focusLine = getReaderFocusLine();
    let low = 0;
    let high = count - 1;
    let hit = -1;
    while (low <= high) {
      const middle = (low + high) >> 1;
      if (root.children[middle].getBoundingClientRect().bottom <= focusLine) {
        low = middle + 1;
      } else {
        hit = middle;
        high = middle - 1;
      }
    }

    if (hit < 0) {
      // 焦点线已越过所有已挂载块。
      if (hasMoreBlocks.value) {
        const last = blockList[count - 1];
        return clamp(last.start + getBlockCharLength(last), 0, totalLength);
      }
      return totalLength;
    }

    const block = blockList[hit];
    const rect = root.children[hit].getBoundingClientRect();
    const ratio = rect.height > 0 ? (focusLine - rect.top) / rect.height : 0;
    return clamp(resolveOffsetInBlock(block, ratio), 0, totalLength);
  }

  /** 把原文偏移滚动到焦点线；返回是否成功定位。 */
  async function scrollToCharOffset(offset: number, smooth = false): Promise<boolean> {
    if (typeof window === "undefined") {
      return false;
    }

    const blockList = blocks.value;
    const index = findBlockIndexForOffset(blockList, offset);
    if (index < 0) {
      window.scrollTo({ top: 0, behavior: "auto" });
      return true;
    }

    if (index >= mountedBlockCount.value) {
      mountedBlockCount.value = Math.min(blockList.length, index + 1 + CONTENT_RENDER_BATCH_SIZE);
    }

    for (let attempt = 0; attempt < 4; attempt += 1) {
      await nextTick();
      const element = contentRef.value?.children[index];
      if (!element || blocks.value !== blockList) {
        if (blocks.value !== blockList) {
          // 期间已切章，放弃本次定位。
          return false;
        }
        await waitForFrame();
        continue;
      }

      const block = blockList[index];
      // 定位到首块开头时直接回到页面顶部，让章节标题可见。
      if (index === 0 && offset <= block.start) {
        window.scrollTo({ top: 0, behavior: smooth ? "smooth" : "auto" });
        return true;
      }

      const rect = element.getBoundingClientRect();
      const targetTop = window.scrollY + rect.top + rect.height * resolveRatioInBlock(block, offset) - getReaderFocusLine();
      window.scrollTo({ top: Math.max(0, targetTop), behavior: smooth ? "smooth" : "auto" });
      return true;
    }

    return false;
  }

  return {
    contentView,
    blocks,
    visibleBlocks,
    hasMoreBlocks,
    mountedBlockCount,
    contentSentinelRef,
    measureViewportCharOffset,
    scrollToCharOffset,
  };
}
