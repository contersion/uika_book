<template>
    <div
      class="reader-page"
      :class="[
        readerThemeClass,
        { 'reader-page--compact': isCompactViewport },
      ]"
      :style="readerStyleVars"
    >
    <div v-if="loading" class="reader-loading">
      <section class="reader-glass reader-loading__panel reader-loading__panel--rail">
        <div class="space-y-2">
          <Skeleton v-for="i in 7" :key="i" class="h-4 w-full" />
        </div>
      </section>
      <section class="reader-loading__main">
        <section class="reader-glass reader-loading__panel">
          <div class="space-y-2">
            <Skeleton v-for="i in 5" :key="i" class="h-4 w-full" />
          </div>
        </section>
        <section class="reader-paper reader-loading__paper">
          <div class="space-y-2">
            <Skeleton v-for="i in 14" :key="i" class="h-4 w-full" />
          </div>
        </section>
      </section>
      <section class="reader-glass reader-loading__panel reader-loading__panel--float">
        <div class="space-y-2">
          <Skeleton v-for="i in 4" :key="i" class="h-4 w-full" />
        </div>
      </section>
    </div>

    <page-status-panel
      v-else-if="pageError"
      variant="error"
      title="阅读页暂时无法打开"
      :description="pageError"
    >
      <template #action>
        <Button @click="loadReader">重新加载</Button>
        <Button variant="ghost" @click="goBack">返回详情</Button>
      </template>
    </page-status-panel>

    <page-status-panel
      v-else-if="chapters.length === 0"
      title="这本书暂时没有可展示的目录"
      description="可以先回到书籍详情页重新解析目录，或稍后再刷新一次。"
    >
      <template #action>
        <Button variant="outline" @click="loadReader">重新加载</Button>
        <Button variant="ghost" @click="goBack">返回详情</Button>
      </template>
    </page-status-panel>

    <div v-else class="reader-shell">
      <aside class="reader-rail" :class="{ 'reader-rail--active': shouldShowChrome }">
        <div class="reader-glass reader-rail__panel" @click.stop>
          <div class="reader-rail__actions">
            <button
              type="button"
              class="reader-rail__action"
              title="返回书架"
              aria-label="返回书架"
              @click.stop="goToBookshelf"
            >
              <Library :size="19" :stroke-width="1.8" />
            </button>
            <button
              type="button"
              class="reader-rail__action"
              title="返回详情"
              aria-label="返回详情"
              @click.stop="goBack"
            >
              <ArrowLeft :size="19" :stroke-width="1.8" />
            </button>
            <span v-if="isCompactViewport" class="reader-rail__title">{{ currentChapterTitle }}</span>
            <button
              type="button"
              class="reader-rail__action"
              title="目录"
              aria-label="目录"
              @click.stop="openDrawer('catalog')"
            >
              <List :size="19" :stroke-width="1.8" />
            </button>
            <button
              type="button"
              class="reader-rail__action"
              title="设置"
              aria-label="设置"
              @click.stop="openDrawer('settings')"
            >
              <Settings :size="19" :stroke-width="1.8" />
            </button>
          </div>
        </div>
      </aside>

      <main class="reader-stage" @click="handleReadingSurfaceTap">
        <section class="reader-stage__hero">
          <p v-if="bookTitle" class="reader-stage__book">{{ bookTitle }}</p>
          <h1 class="reader-stage__title">{{ currentChapterTitle }}</h1>
          <p class="reader-stage__meta reader-stage__stat">
            {{ currentChapterPositionLabel }} · 已读 {{ progressPercentLabel }} · {{ syncStatusTagLabel }}
          </p>
        </section>

        <section class="reader-paper">
          <Alert v-if="chapterError" variant="destructive" class="reader-page__alert">
            {{ chapterError }}
          </Alert>

          <div v-if="!currentChapter && chapterLoading" class="reader-content reader-content--loading">
            <div class="space-y-2">
              <Skeleton v-for="i in 10" :key="i" class="h-4 w-full" />
            </div>
          </div>

          <article
            v-else
            ref="contentRef"
            class="reader-content"
            :class="{ 'reader-content--dimmed': chapterLoading }"
          >
            <template v-if="currentChapter">
              <template
                v-for="(block, index) in visibleChapterBlocks"
                :key="`block-${currentChapterIndex}-${index}`"
              >
                <p
                  v-if="block.type === 'paragraph'"
                  class="reader-content__paragraph"
                >
                  {{ block.content }}
                </p>
                <figure v-else class="reader-content__image-block">
                  <img
                    class="reader-content__image"
                    :src="block.src"
                    :alt="block.alt"
                    loading="lazy"
                  />
                </figure>
              </template>
              <!-- 超长章节分批渲染的哨兵：进入视口附近时追加下一批 -->
              <div
                v-if="hasMoreBlocks"
                ref="contentSentinelRef"
                class="reader-content__sentinel"
                aria-hidden="true"
              ></div>
            </template>
            <template v-else>正文载入中...</template>
          </article>
          <section v-if="isCompactViewport" class="reader-paper__chapter-nav" @click.stop>
            <div class="reader-paper__chapter-actions">
              <Button
                class="w-full"
                size="lg"
                variant="outline"
                :disabled="!canGoPrev || chapterLoading"
                @click="handlePrevChapter"
              >
                上一章
              </Button>
              <Button
                class="w-full"
                size="lg"
                :disabled="!canGoNext || chapterLoading"
                @click="handleNextChapter"
              >
                下一章
              </Button>
            </div>
          </section>
        </section>
      </main>

      <aside class="reader-float" :class="{ 'reader-float--active': shouldShowChrome }">
        <div class="reader-glass reader-float__panel" @click.stop>
          <div class="reader-float__stat">
            <span>{{ isCompactViewport ? currentChapterPositionLabel : "已读进度" }}</span>
            <strong>{{ progressPercentLabel }}</strong>
          </div>

          <div class="reader-progress-bar">
            <div
              class="reader-progress-bar__fill"
              :style="{ width: currentProgressPercent + '%' }"
            ></div>
          </div>

          <div class="reader-float__actions">
            <Button variant="outline" size="sm" :disabled="!canGoPrev || chapterLoading" @click="handlePrevChapter">
              <ChevronLeft :size="15" :stroke-width="2" />
              上一章
            </Button>
            <Button size="sm" :disabled="!canGoNext || chapterLoading" @click="handleNextChapter">
              下一章
              <ChevronRight :size="15" :stroke-width="2" />
            </Button>
          </div>
        </div>
      </aside>
    </div>

    <transition name="reader-drawer">
      <div
        v-if="isDrawerOpen"
        class="reader-drawer"
        :class="{ 'reader-drawer--settings': activeDrawer === 'settings' }"
      >
        <div class="reader-drawer__backdrop" @click="activeDrawer = null"></div>
        <div
          class="reader-drawer__panel"
          :class="{ 'reader-drawer__panel--catalog': activeDrawer === 'catalog' }"
          :style="drawerPanelStyle"
        >
        <template v-if="activeDrawer === 'catalog'">
          <div
            class="reader-drawer__surface reader-drawer__surface--catalog"
            :class="readerThemeClass"
          >
            <div class="reader-drawer__header">
              <span class="reader-drawer__title">{{ drawerTitle }}</span>
              <button type="button" class="reader-drawer__close" aria-label="关闭" @click="activeDrawer = null">
                <X :size="18" :stroke-width="1.8" />
              </button>
            </div>
            <div class="reader-drawer__summary">
            <div>
              <span>{{ currentChapterPositionLabel }}</span>
              <strong>{{ progressPercentLabel }}</strong>
            </div>
            <p>{{ syncedProgressLabel }}</p>
          </div>

          <div class="reader-progress-bar reader-drawer__progress">
            <div
              class="reader-progress-bar__fill"
              :style="{ width: currentProgressPercent + '%' }"
            ></div>
          </div>

          <div class="reader-catalog__jump">
            <div class="reader-catalog__jump-label">
              <span>快速跳转</span>
              <strong>第 {{ catalogJumpDisplay }} 章</strong>
            </div>
            <Slider
              v-model="catalogJumpIndex"
              :min="0"
              :max="Math.max(0, chapters.length - 1)"
              :step="1"
            />
          </div>

            <div
              ref="catalogListRef"
              class="reader-catalog__list reader-catalog__list--drawer"
              @scroll="handleCatalogScroll"
            >
              <div class="reader-catalog__track" :style="catalogTrackStyle">
                <button
                  v-for="{ item: chapter } in catalogVisibleItems"
                  :key="`drawer-${chapter.id}`"
                  type="button"
                  class="reader-catalog__item"
                  :class="{
                    'reader-catalog__item--active': chapter.chapter_index === currentChapterIndex,
                  }"
                  @click="handleChapterSelect(chapter.chapter_index)"
                >
                  <span class="reader-catalog__index">{{ formatChapterOrdinal(chapter.chapter_index) }}</span>
                  <strong class="reader-catalog__title">{{ chapter.chapter_title }}</strong>
                </button>
              </div>
            </div>
          </div>
        </template>

        <template v-else>
          <div class="reader-drawer__surface" :class="readerThemeClass">
            <div class="reader-drawer__header">
              <span class="reader-drawer__title">{{ drawerTitle }}</span>
              <button type="button" class="reader-drawer__close" aria-label="关闭" @click="activeDrawer = null">
                <X :size="18" :stroke-width="1.8" />
              </button>
            </div>
            <div class="reader-settings">
            <section class="reader-settings__group">
              <div class="reader-settings__label-row">
                <span>字体大小</span>
                <strong>{{ preferences.fontSize }}px</strong>
              </div>
              <Slider v-model="preferences.fontSize" :min="15" :max="28" :step="1" />
            </section>

            <section class="reader-settings__group">
              <div class="reader-settings__label-row">
                <span>行高</span>
                <strong>{{ preferences.lineHeight.toFixed(2) }}</strong>
              </div>
              <Slider v-model="preferences.lineHeight" :min="1.45" :max="2.5" :step="0.05" />
            </section>

            <section class="reader-settings__group">
              <div class="reader-settings__label-row">
                <span>阅读主题</span>
                <strong>{{ preferences.theme === 'dark' ? '深色' : '浅色' }}</strong>
              </div>
              <div class="reader-settings__theme-mode">{{ readerThemeLabel }}</div>
              <div class="flex flex-wrap gap-2">
                <label
                  class="reader-radio"
                  :class="{ 'reader-radio--active': preferences.theme === 'light' }"
                >
                  <input v-model="preferences.theme" type="radio" value="light" class="sr-only" />
                  <span>浅色</span>
                </label>
                <label
                  class="reader-radio"
                  :class="{ 'reader-radio--active': preferences.theme === 'dark' }"
                >
                  <input v-model="preferences.theme" type="radio" value="dark" class="sr-only" />
                  <span>深色</span>
                </label>
              </div>
            </section>

            <section class="reader-settings__group">
              <div class="reader-settings__label-row">
                <span>正文字体</span>
                <strong>{{ preferences.fontFamily === 'system' ? '系统字体' : '霞鹜文楷' }}</strong>
              </div>
              <div class="flex flex-wrap gap-2">
                <label
                  class="reader-radio"
                  :class="{ 'reader-radio--active': preferences.fontFamily === 'lxgwwenkai' }"
                >
                  <input v-model="preferences.fontFamily" type="radio" value="lxgwwenkai" class="sr-only" />
                  <span>霞鹜文楷</span>
                </label>
                <label
                  class="reader-radio"
                  :class="{ 'reader-radio--active': preferences.fontFamily === 'system' }"
                >
                  <input v-model="preferences.fontFamily" type="radio" value="system" class="sr-only" />
                  <span>系统字体</span>
                </label>
              </div>
            </section>

            <section class="reader-settings__group">
              <div class="reader-settings__label-row">
                <span>字间距</span>
                <strong>{{ preferences.letterSpacing.toFixed(2) }}px</strong>
              </div>
              <Slider v-model="preferences.letterSpacing" :min="0" :max="2" :step="0.05" />
            </section>

            <section class="reader-settings__group">
              <div class="reader-settings__label-row">
                <span>段间距</span>
                <strong>{{ preferences.paragraphSpacing.toFixed(2) }}x</strong>
              </div>
              <Slider v-model="preferences.paragraphSpacing" :min="0" :max="2.5" :step="0.05" />
            </section>

            <section class="reader-settings__group">
              <div class="reader-settings__label-row">
                <span>阅读宽度</span>
                <strong>{{ preferences.contentWidth }}ch</strong>
              </div>
              <Slider v-model="preferences.contentWidth" :min="56" :max="96" :step="1" />
            </section>

            <section v-if="isCompactViewport" class="reader-settings__group">
              <div class="reader-settings__label-row">
                <span>点击翻页</span>
                <strong>{{ tapPagingEnabled ? '已开启' : '已关闭' }}</strong>
              </div>
              <div class="reader-settings__theme-mode">开启后点击屏幕左/右三分之一翻上/下一屏，中间呼出工具栏</div>
              <div class="flex flex-wrap gap-2">
                <label class="reader-radio" :class="{ 'reader-radio--active': !tapPagingEnabled }">
                  <input v-model="tapPagingEnabled" type="radio" :value="false" class="sr-only" />
                  <span>关闭</span>
                </label>
                <label class="reader-radio" :class="{ 'reader-radio--active': tapPagingEnabled }">
                  <input v-model="tapPagingEnabled" type="radio" :value="true" class="sr-only" />
                  <span>开启</span>
                </label>
              </div>
            </section>
            </div>
          </div>
        </template>
        </div>
      </div>
    </transition>
    </div>
</template>
<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { Slider } from "@/components/ui/slider";
import { useRoute, useRouter } from "vue-router";
import { ArrowLeft, ChevronLeft, ChevronRight, Library, List, Settings, X } from "lucide-vue-next";
// 自托管霹鹜文楷（正文 400 + 标题 700）：随阅读页 chunk 加载，按 unicode-range 只拉取用到的分片。
import "lxgw-wenkai-webfont/lxgwwenkai-regular.css";
import "lxgw-wenkai-webfont/lxgwwenkai-bold.css";

import { booksApi } from "../api/books";
import { ApiError, getErrorMessage } from "../api/client";
import { usePreferencesStore } from "../stores/preferences";
import type { ReaderPreferencesState } from "../stores/preferences";
import { useBooksCacheStore } from "../stores/booksCache";
import type { BookChapter, BookChapterContent } from "../types/api";
import PageStatusPanel from "../components/PageStatusPanel.vue";
import { formatPercent } from "../utils/format";
import { pickNewestProgress } from "../utils/reader-content";
import { createRequestGuard } from "../utils/request-guard";
import { useFixedVirtualList } from "../composables/useFixedVirtualList";
import { useReaderContent } from "../composables/useReaderContent";
import {
  PROGRESS_THROTTLE_MS,
  loadProgressFromLocal,
  saveProgressToLocal,
  toProgressSnapshot,
  useReaderProgressSync,
} from "../composables/useReaderProgressSync";
import type { ProgressSnapshot } from "../composables/useReaderProgressSync";

const COMPACT_BREAKPOINT = 980;
const MOBILE_CONTENT_WIDTH_MIN_PERCENT = 84;
const MOBILE_CONTENT_WIDTH_MAX_PERCENT = 100;
// 目录项固定高度 72px（.reader-catalog__item）+ 轨道 gap 10px（.reader-catalog__track）；改 CSS 时必须同步。
const CATALOG_ITEM_HEIGHT = 72;
const CATALOG_ITEM_GAP = 10;
// 章节正文内存缓存条数（含预取的下一章）。
const CHAPTER_CACHE_LIMIT = 5;
// 程序触发滚动后忽略滚动事件的时长，避免把定位过程误记为阅读进度。
const PROGRAMMATIC_SCROLL_SUPPRESS_MS = 420;
const SMOOTH_SCROLL_SUPPRESS_MS = 900;
const RESIZE_SETTLE_MS = 180;

type ReaderDrawerView = "catalog" | "settings";

interface RouteChapterState {
  provided: boolean;
  valid: boolean;
  value: number;
}

const props = withDefaults(
  defineProps<{
    bookId: number;
    chapterIndex?: number;
  }>(),
  {
    chapterIndex: 0,
  },
);

const route = useRoute();
const router = useRouter();
const preferencesStore = usePreferencesStore();
const booksCacheStore = useBooksCacheStore();

// 阅读偏好直接透传 store：读走 store 响应式，写走 patchReader（含归一化与防抖保存），
// 不再维护本地副本 + 双向 deep watch，避免保存响应回灌时把滑块"拉回"。
const preferences = new Proxy({} as ReaderPreferencesState, {
  get: (_target, key) => preferencesStore.reader[key as keyof ReaderPreferencesState],
  set: (_target, key, value) => {
    preferencesStore.patchReader({ [key]: value } as Partial<ReaderPreferencesState>);
    return true;
  },
});

// 章节列表与正文都是整体替换，用 shallowRef 避免对上千章目录做深层代理。
const chapters = shallowRef<BookChapter[]>([]);
const currentChapter = shallowRef<BookChapterContent | null>(null);
const bookTitle = ref("");
const currentChapterIndex = ref(0);
const loading = ref(true);
const chapterLoading = ref(false);
const pageError = ref<string | null>(null);
const chapterError = ref<string | null>(null);
const contentRef = ref<HTMLElement | null>(null);
const activeDrawer = ref<ReaderDrawerView | null>(null);
const mobileChromeVisible = ref(false);
const viewportWidth = ref(COMPACT_BREAKPOINT + 200);
const catalogJumpIndex = ref(0);

let scrollRafId: number | null = null;
let suppressScrollTrackingUntil = 0;
let userScrolledSinceRestore = false;
let layoutRestoreToken = 0;
let resizeAnchorOffset: number | null = null;
let resizeTimer: ReturnType<typeof setTimeout> | null = null;
// 切章/整页加载请求守卫：快速连点或 bookId 切换时，旧响应不得覆盖新状态。
const chapterRequestGuard = createRequestGuard();
const readerLoadGuard = createRequestGuard();
// 章节正文缓存（Map 插入序即 LRU 序），用于"下一章"预取与回翻。
const chapterContentCache = new Map<number, Promise<BookChapterContent>>();

const currentChapterTitle = computed(() => {
  return (
    currentChapter.value?.chapter_title ||
    chapters.value.find((chapter) => chapter.chapter_index === currentChapterIndex.value)?.chapter_title ||
    "正在载入章节"
  );
});

const {
  visibleBlocks: visibleChapterBlocks,
  hasMoreBlocks,
  contentSentinelRef,
  measureViewportCharOffset,
  scrollToCharOffset,
} = useReaderContent({
  currentChapter,
  fallbackTitle: currentChapterTitle,
  contentRef,
});

const {
  progress,
  sessionProgress,
  syncState,
  hasMeaningfulReadingActivity,
  reset: resetProgressSync,
  recordSnapshot,
  flush: flushProgress,
  dispose: disposeProgressSync,
} = useReaderProgressSync({
  bookId: () => props.bookId,
  captureSnapshot: () => captureCurrentProgressSnapshot(),
  canSync: () => !!currentChapter.value,
});

const {
  containerRef: catalogListRef,
  visibleItems: catalogVisibleItems,
  trackStyle: catalogTrackStyle,
  onScroll: handleCatalogScroll,
  scrollToIndex: scrollCatalogToIndex,
} = useFixedVirtualList(chapters, {
  itemHeight: CATALOG_ITEM_HEIGHT,
  gap: CATALOG_ITEM_GAP,
});

const isCompactViewport = computed(() => viewportWidth.value <= COMPACT_BREAKPOINT);
const shouldShowChrome = computed(() => !isCompactViewport.value || mobileChromeVisible.value);
const progressPercentLabel = computed(() => formatPercent(currentProgressPercent.value));
const readerThemeClass = computed(() => `reader-page--${preferences.theme}`);
const readerThemeLabel = computed(() => (preferences.theme === "dark" ? "黑夜模式" : "白天模式"));
const drawerTitle = computed(() => (activeDrawer.value === "settings" ? "阅读设置" : "章节目录"));
const drawerWidth = computed(() => Math.min(Math.max(viewportWidth.value - 24, 280), 380));
const isDrawerOpen = computed(() => activeDrawer.value !== null);
// 手机端设置面板为底部弹层（宽度由 CSS 决定），其余情况按视口计算抽屉宽度。
const drawerPanelStyle = computed(() =>
  activeDrawer.value === "settings" && isCompactViewport.value
    ? undefined
    : { width: `${drawerWidth.value}px` },
);
// 点击翻页：纯前端偏好（不进服务端偏好结构），仅移动端生效。
const TAP_PAGING_STORAGE_KEY = "uika_book.reader.tap-paging";
const tapPagingEnabled = ref(readTapPagingPreference());
watch(tapPagingEnabled, (enabled) => {
  try {
    localStorage.setItem(TAP_PAGING_STORAGE_KEY, enabled ? "1" : "0");
  } catch {
    // ignore
  }
});
const currentChapterPositionLabel = computed(() => {
  if (chapters.value.length === 0) {
    return "暂无目录";
  }

  return `第 ${currentChapterIndex.value + 1} / ${chapters.value.length} 章`;
});
const currentProgressPercent = computed(() => {
  if (sessionProgress.value) {
    return sessionProgress.value.percent;
  }

  if (progress.value) {
    return progress.value.percent;
  }

  if (chapters.value.length === 0) {
    return 0;
  }

  return roundPercent(((currentChapterIndex.value + 1) / chapters.value.length) * 100);
});
const syncStatusTagLabel = computed(() => {
  if (syncState.value === "syncing") {
    return "同步中";
  }

  if (syncState.value === "pending") {
    return "待同步";
  }

  if (syncState.value === "error") {
    return "同步待重试";
  }

  return progress.value ? "已同步" : "未同步";
});
const syncedProgressLabel = computed(() => {
  const displayPercent = formatPercent(currentProgressPercent.value);

  if (!progress.value && !sessionProgress.value) {
    return "还没有云端阅读进度";
  }

  if (syncState.value === "syncing") {
    return `正在同步阅读进度 · ${displayPercent}`;
  }

  if (syncState.value === "pending") {
    return `本地阅读到 ${displayPercent}，将于 ${Math.round(PROGRESS_THROTTLE_MS / 1000)} 秒内自动同步`;
  }

  if (syncState.value === "error") {
    return `同步失败，后续会继续重试 · ${displayPercent}`;
  }

  if (progress.value) {
    return `已同步到云端 ${formatPercent(progress.value.percent)} · 第 ${progress.value.chapter_index + 1} 章`;
  }

  return `当前进度 ${displayPercent}`;
});
const canGoPrev = computed(() => currentChapterIndex.value > 0);
const canGoNext = computed(() => currentChapterIndex.value < chapters.value.length - 1);
const catalogJumpDisplay = computed(() => catalogJumpIndex.value + 1);
const readerStyleVars = computed(() => ({
  "--reader-font-size": `${preferences.fontSize}px`,
  "--reader-line-height": String(preferences.lineHeight),
  "--reader-letter-spacing": `${preferences.letterSpacing}px`,
  "--reader-paragraph-spacing": String(preferences.paragraphSpacing),
  "--reader-content-width": `${preferences.contentWidth}ch`,
  "--reader-content-width-mobile": `${mapReaderContentWidthForMobile(preferences.contentWidth)}%`,
}));

watch(
  () => props.bookId,
  () => {
    void loadReader();
  },
  { immediate: true },
);

watch(
  () => route.params.chapterIndex,
  (value, previousValue) => {
    if (value === previousValue || loading.value || chapterLoading.value || chapters.value.length === 0) {
      return;
    }

    const state = getRouteChapterState();
    if (!state.provided) {
      return;
    }

    const normalizedIndex = normalizeChapterIndex(state.value);
    if (normalizedIndex === currentChapterIndex.value) {
      return;
    }

    void openChapter(normalizedIndex, {
      syncRoute: !state.valid || normalizedIndex !== state.value,
      replace: true,
      smoothScroll: false,
      restoreCharOffset: 0,
    });
  },
);

watch(
  () => activeDrawer.value,
  (value, previousValue) => {
    if (value === previousValue || value !== "catalog") {
      return;
    }

    catalogJumpIndex.value = currentChapterIndex.value;
    void scrollCatalogToCurrentChapter();
  },
);

watch(catalogJumpIndex, (index) => {
  if (activeDrawer.value === "catalog") {
    scrollCatalogToIndex(index);
  }
});

// 抽屉打开时锁住页面滚动：避免双滚动条，也避免列表滚到底后滚动链传到正文、误更新阅读进度。
watch(isDrawerOpen, (open) => setPageScrollLocked(open));

function setPageScrollLocked(locked: boolean) {
  if (typeof document === "undefined") {
    return;
  }
  document.documentElement.classList.toggle("reader-scroll-locked", locked);
}

function readTapPagingPreference() {
  try {
    return typeof localStorage !== "undefined" && localStorage.getItem(TAP_PAGING_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

watch(currentChapterIndex, (value, previousValue) => {
  if (value === previousValue || activeDrawer.value !== "catalog") {
    return;
  }

  catalogJumpIndex.value = value;
  void scrollCatalogToCurrentChapter();
});

// 排版参数变化会让正文重排：在 DOM 更新前（pre）测量焦点处偏移，更新后滚回同一位置。
// 多源形式逐项比较，只切换主题等不影响排版的修改不会触发。
watch(
  [
    () => preferences.fontSize,
    () => preferences.lineHeight,
    () => preferences.letterSpacing,
    () => preferences.paragraphSpacing,
    () => preferences.contentWidth,
    () => preferences.fontFamily,
  ],
  () => {
    if (loading.value || chapterLoading.value || !currentChapter.value) {
      return;
    }

    const offset = measureViewportCharOffset() ?? getSessionOffsetForCurrentChapter();
    if (offset === null) {
      return;
    }

    void restoreLayoutAnchor(offset, preferences.fontFamily === "lxgwwenkai");
  },
  { flush: "pre" },
);

onMounted(() => {
  if (typeof window === "undefined") {
    return;
  }

  syncViewportState();
  window.addEventListener("resize", handleWindowResize, { passive: true });
  window.addEventListener("scroll", handleWindowScroll, { passive: true });
  window.addEventListener("pagehide", handlePageHide);
  window.addEventListener("beforeunload", handleBeforeUnload);
  document.addEventListener("visibilitychange", handleVisibilityChange);
});

onBeforeUnmount(() => {
  // 卸载前（DOM 仍在文档中）备份当前进度，防止导航后刷新丢失。
  if (hasMeaningfulReadingActivity.value) {
    const snapshot = captureCurrentProgressSnapshot() ?? sessionProgress.value;
    if (snapshot) {
      saveProgressToLocal(props.bookId, snapshot);
    }
  }

  disposeProgressSync();
  // 使进行中的切章/加载/定位任务失效，卸载后不得再写状态。
  chapterRequestGuard.invalidate();
  readerLoadGuard.invalidate();
  layoutRestoreToken += 1;
  chapterContentCache.clear();

  if (typeof window === "undefined") {
    return;
  }

  if (scrollRafId !== null) {
    window.cancelAnimationFrame(scrollRafId);
    scrollRafId = null;
  }
  if (resizeTimer !== null) {
    clearTimeout(resizeTimer);
    resizeTimer = null;
  }

  window.removeEventListener("resize", handleWindowResize);
  window.removeEventListener("scroll", handleWindowScroll);
  window.removeEventListener("pagehide", handlePageHide);
  window.removeEventListener("beforeunload", handleBeforeUnload);
  document.removeEventListener("visibilitychange", handleVisibilityChange);
  setPageScrollLocked(false);

  void preferencesStore.flushPendingPatch();
});

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function roundPercent(value: number) {
  return Number(value.toFixed(2));
}

function waitForNextPaint() {
  if (typeof window === "undefined") {
    return Promise.resolve();
  }

  return new Promise<void>((resolve) => {
    window.requestAnimationFrame(() => resolve());
  });
}

function mapReaderContentWidthForMobile(contentWidth: number) {
  const ratio = clamp((contentWidth - 56) / (96 - 56), 0, 1);
  const percent = MOBILE_CONTENT_WIDTH_MIN_PERCENT
    + (MOBILE_CONTENT_WIDTH_MAX_PERCENT - MOBILE_CONTENT_WIDTH_MIN_PERCENT) * ratio;
  return Number(percent.toFixed(2));
}

function getRouteChapterState(): RouteChapterState {
  const raw = Array.isArray(route.params.chapterIndex)
    ? route.params.chapterIndex[0]
    : route.params.chapterIndex;

  if (raw === undefined) {
    return {
      provided: false,
      valid: true,
      value: 0,
    };
  }

  const parsed = Number(raw);
  return {
    provided: true,
    valid: Number.isFinite(parsed),
    value: Number.isFinite(parsed) ? parsed : 0,
  };
}

function normalizeChapterIndex(index: number) {
  if (chapters.value.length === 0) {
    return 0;
  }

  return clamp(index, 0, chapters.value.length - 1);
}

function formatChapterOrdinal(index: number) {
  return `第 ${index + 1} 章`;
}

function syncViewportState() {
  if (typeof window === "undefined") {
    return;
  }

  viewportWidth.value = window.innerWidth;

  if (!isCompactViewport.value) {
    mobileChromeVisible.value = true;
    return;
  }

  if (!activeDrawer.value) {
    mobileChromeVisible.value = false;
  }
}

function getSessionOffsetForCurrentChapter() {
  const snapshot = sessionProgress.value;
  return snapshot && snapshot.chapter_index === currentChapterIndex.value ? snapshot.char_offset : null;
}

/** 排版/视口变化后把指定偏移滚回焦点线；新任务会取消旧任务。 */
async function restoreLayoutAnchor(offset: number, waitForFonts = false) {
  const token = ++layoutRestoreToken;
  suppressScrollTrackingUntil = Date.now() + PROGRAMMATIC_SCROLL_SUPPRESS_MS;
  await nextTick();

  if (waitForFonts && typeof document !== "undefined" && document.fonts) {
    await waitForNextPaint();
    await document.fonts.ready;
  }

  if (token !== layoutRestoreToken || !currentChapter.value) {
    return;
  }

  suppressScrollTrackingUntil = Date.now() + PROGRAMMATIC_SCROLL_SUPPRESS_MS;
  await scrollToCharOffset(offset);
}

/** 正文字体（如 CDN 上的霞鹜文楷）晚于定位加载完成时，若用户还没滚动则重新定位一次。 */
function scheduleFontSettleRestore(offset: number, requestId: number) {
  if (typeof document === "undefined" || !document.fonts || document.fonts.status === "loaded") {
    return;
  }

  void document.fonts.ready.then(() => {
    if (!userScrolledSinceRestore && chapterRequestGuard.isCurrent(requestId)) {
      void restoreLayoutAnchor(offset);
    }
  });
}

function handleWindowResize() {
  const previousWidth = viewportWidth.value;
  syncViewportState();

  // 只关心宽度变化（旋转屏幕、调整窗口）；移动端地址栏伸缩只改高度，不做处理。
  if (viewportWidth.value === previousWidth || loading.value || chapterLoading.value || !currentChapter.value) {
    return;
  }

  // 以变化前最后一次测得的进度为锚点，等尺寸稳定后恢复。
  if (resizeAnchorOffset === null) {
    resizeAnchorOffset = getSessionOffsetForCurrentChapter();
  }
  suppressScrollTrackingUntil = Date.now() + PROGRAMMATIC_SCROLL_SUPPRESS_MS;

  if (resizeTimer !== null) {
    clearTimeout(resizeTimer);
  }
  resizeTimer = setTimeout(() => {
    resizeTimer = null;
    const offset = resizeAnchorOffset;
    resizeAnchorOffset = null;
    if (offset !== null) {
      void restoreLayoutAnchor(offset);
    }
  }, RESIZE_SETTLE_MS);
}

function openDrawer(view: ReaderDrawerView) {
  activeDrawer.value = view;
  mobileChromeVisible.value = true;
}

async function scrollCatalogToCurrentChapter() {
  // 抽屉 v-if 挂载后容器即可测量（过渡动画只改 transform，不影响布局），无需等待动画结束。
  await nextTick();
  if (activeDrawer.value !== "catalog") {
    return;
  }
  scrollCatalogToIndex(currentChapterIndex.value);
}

function handleReadingSurfaceTap(event: MouseEvent) {
  if (!isCompactViewport.value || activeDrawer.value) {
    return;
  }

  // 点击翻页：左/右三分之一翻上/下一屏（保留一点重叠便于接续），中间区域仍切换工具栏。
  if (tapPagingEnabled.value && typeof window !== "undefined") {
    const zone = event.clientX / Math.max(window.innerWidth, 1);
    if (zone < 1 / 3 || zone > 2 / 3) {
      const direction = zone < 1 / 3 ? -1 : 1;
      mobileChromeVisible.value = false;
      window.scrollBy({ top: direction * Math.max(window.innerHeight - 96, 120), behavior: "smooth" });
      return;
    }
  }

  mobileChromeVisible.value = !mobileChromeVisible.value;
}

function buildProgressSnapshotForPosition(
  chapterIndex: number,
  charOffset: number,
  chapterLength = currentChapter.value?.content.length || 0,
): ProgressSnapshot {
  const normalizedChapterIndex = normalizeChapterIndex(chapterIndex);
  const normalizedCharOffset = chapterLength > 0 ? clamp(charOffset, 0, chapterLength) : 0;
  const chapterRatio = chapterLength > 0 ? normalizedCharOffset / chapterLength : 0;
  const percent = chapters.value.length > 0
    ? roundPercent(((normalizedChapterIndex + chapterRatio) / chapters.value.length) * 100)
    : 0;

  return {
    chapter_index: normalizedChapterIndex,
    char_offset: normalizedCharOffset,
    percent,
    updated_at: new Date().toISOString(),
  };
}

/** 测量当前视口进度；DOM 不可测时返回 null（不能当作 0，否则会把进度写回章首）。 */
function captureCurrentProgressSnapshot(): ProgressSnapshot | null {
  if (!currentChapter.value) {
    return null;
  }

  const offset = measureViewportCharOffset();
  if (offset === null) {
    return null;
  }

  return buildProgressSnapshotForPosition(
    currentChapterIndex.value,
    offset,
    currentChapter.value.content.length,
  );
}

function syncSessionProgressFromViewport() {
  const snapshot = captureCurrentProgressSnapshot();
  if (snapshot) {
    recordSnapshot(snapshot);
  }
}

async function loadProgressSafely(bookId: number) {
  try {
    return await booksApi.getProgress(bookId);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return null;
    }

    throw error;
  }
}

async function loadBookDetailSafely(bookId: number) {
  try {
    return await booksApi.detail(bookId);
  } catch {
    return null;
  }
}

function fetchChapterContent(index: number) {
  const cached = chapterContentCache.get(index);
  if (cached) {
    // 命中后移到末尾，保持 LRU 顺序。
    chapterContentCache.delete(index);
    chapterContentCache.set(index, cached);
    return cached;
  }

  const pending = booksApi.chapterContent(props.bookId, index);
  chapterContentCache.set(index, pending);
  pending.catch(() => {
    if (chapterContentCache.get(index) === pending) {
      chapterContentCache.delete(index);
    }
  });

  while (chapterContentCache.size > CHAPTER_CACHE_LIMIT) {
    const oldestKey = chapterContentCache.keys().next().value;
    if (oldestKey === undefined) {
      break;
    }
    chapterContentCache.delete(oldestKey);
  }

  return pending;
}

/** 空闲时预取下一章，切章时直接命中缓存。 */
function prefetchNextChapter(index: number) {
  if (typeof window === "undefined" || index + 1 >= chapters.value.length) {
    return;
  }

  const bookId = props.bookId;
  const run = () => {
    if (bookId !== props.bookId) {
      return;
    }
    void fetchChapterContent(index + 1).catch(() => {
      // 预取失败静默，真正打开时会重新请求并展示错误。
    });
  };

  if ("requestIdleCallback" in window) {
    window.requestIdleCallback(run, { timeout: 2000 });
  } else {
    setTimeout(run, 800);
  }
}

async function loadReader() {
  const loadId = readerLoadGuard.next();
  // 新一轮加载使进行中的切章请求失效，避免旧章节内容覆盖新书籍状态。
  chapterRequestGuard.invalidate();
  chapterContentCache.clear();
  loading.value = true;
  pageError.value = null;
  chapterError.value = null;
  activeDrawer.value = null;
  mobileChromeVisible.value = !isCompactViewport.value;
  bookTitle.value = "";
  resetProgressSync();

  const bookId = props.bookId;

  try {
    // 优先从缓存读取章节列表与书籍信息，避免网络慢时重复等待
    const cachedChapters = booksCacheStore.getChapters(bookId);
    const cachedBookDetail = booksCacheStore.getBookDetail(bookId);

    const [bookDetail, chapterList, latestProgress] = await Promise.all([
      cachedBookDetail ? Promise.resolve(cachedBookDetail) : loadBookDetailSafely(bookId),
      cachedChapters ? Promise.resolve(cachedChapters) : booksApi.chapters(bookId),
      loadProgressSafely(bookId),
    ]);

    if (!readerLoadGuard.isCurrent(loadId)) {
      // bookId 已切换或组件已卸载，丢弃过期加载结果。
      return;
    }

    bookTitle.value = bookDetail?.title || "";
    chapters.value = chapterList;

    // 合并云端进度与本地备份：与后端 last-write-wins 一致，取 updated_at 较新的一份。
    // 本地备份只在未成功同步时存在，因此通常代表本设备最新状态；其他设备读得更晚时云端胜出。
    const serverProgress = latestProgress ? toProgressSnapshot(latestProgress) : null;
    const mergedProgress = pickNewestProgress(serverProgress, loadProgressFromLocal(bookId));
    resetProgressSync(mergedProgress);

    // 如果使用了缓存，后台静默刷新最新数据
    if (cachedChapters) {
      void booksApi.chapters(bookId).then((fresh) => {
        if (!readerLoadGuard.isCurrent(loadId)) {
          return;
        }
        chapters.value = fresh;
        booksCacheStore.set(bookId, { chapters: fresh });
      }).catch(() => {
        // 静默失败，保持缓存数据
      });
    }

    if (chapterList.length === 0) {
      currentChapter.value = null;
      currentChapterIndex.value = 0;
      return;
    }

    // URL 带 chapterIndex（从书架/详情页跳转）时打开该章；否则打开合并进度所在章。
    const routeState = getRouteChapterState();
    const shouldUseRouteChapter = routeState.provided && routeState.valid;
    const requestedIndex = shouldUseRouteChapter
      ? routeState.value
      : mergedProgress?.chapter_index ?? 0;
    const normalizedIndex = normalizeChapterIndex(requestedIndex);
    const restoreCharOffset = mergedProgress?.chapter_index === normalizedIndex
      ? mergedProgress.char_offset
      : 0;
    const shouldSyncRoute = routeState.provided
      ? !routeState.valid || normalizedIndex !== routeState.value
      : normalizedIndex !== 0;

    // 先结束页面 loading，让 DOM 渲染出来，再恢复滚动位置
    loading.value = false;

    await openChapter(normalizedIndex, {
      syncRoute: shouldSyncRoute,
      replace: true,
      smoothScroll: false,
      restoreCharOffset,
    });
  } catch (error) {
    if (!readerLoadGuard.isCurrent(loadId)) {
      return;
    }
    bookTitle.value = "";
    chapters.value = [];
    resetProgressSync();
    currentChapter.value = null;
    pageError.value = getErrorMessage(error);
  } finally {
    if (readerLoadGuard.isCurrent(loadId) && loading.value) {
      loading.value = false;
    }
  }
}

async function openChapter(
  chapterIndex: number,
  options: {
    syncRoute?: boolean;
    replace?: boolean;
    smoothScroll?: boolean;
    restoreCharOffset?: number;
    saveAfterOpen?: boolean;
  } = {},
) {
  if (chapters.value.length === 0) {
    return;
  }

  const normalizedIndex = normalizeChapterIndex(chapterIndex);
  const requestId = chapterRequestGuard.next();
  chapterLoading.value = true;
  chapterError.value = null;

  try {
    const content = await fetchChapterContent(normalizedIndex);
    if (!chapterRequestGuard.isCurrent(requestId)) {
      // 期间已发起更新的切章请求，丢弃这个过期响应。
      return;
    }
    const restoreCharOffset = clamp(
      options.restoreCharOffset ?? 0,
      0,
      content.content.length,
    );

    currentChapter.value = content;
    currentChapterIndex.value = normalizedIndex;
    sessionProgress.value = buildProgressSnapshotForPosition(
      normalizedIndex,
      restoreCharOffset,
      content.content.length,
    );

    if (options.syncRoute) {
      await router[options.replace ? "replace" : "push"]({
        name: "reader",
        params: {
          bookId: props.bookId,
          chapterIndex: normalizedIndex,
        },
      });
      if (!chapterRequestGuard.isCurrent(requestId)) {
        return;
      }
    }

    userScrolledSinceRestore = false;
    suppressScrollTrackingUntil = Date.now()
      + (options.smoothScroll ? SMOOTH_SCROLL_SUPPRESS_MS : PROGRAMMATIC_SCROLL_SUPPRESS_MS);
    await scrollToCharOffset(restoreCharOffset, !!options.smoothScroll);
    scheduleFontSettleRestore(restoreCharOffset, requestId);
    prefetchNextChapter(normalizedIndex);

    if (options.saveAfterOpen && sessionProgress.value) {
      hasMeaningfulReadingActivity.value = true;
      await flushProgress("chapter-change", {
        snapshot: sessionProgress.value,
        force: true,
      });
    }
  } catch (error) {
    if (!chapterRequestGuard.isCurrent(requestId)) {
      return;
    }
    const message = getErrorMessage(error);

    if (!currentChapter.value) {
      pageError.value = message;
    } else {
      chapterError.value = message;
    }
  } finally {
    if (chapterRequestGuard.isCurrent(requestId)) {
      chapterLoading.value = false;
    }
  }
}

function handleWindowScroll() {
  if (
    typeof window === "undefined" ||
    loading.value ||
    chapterLoading.value ||
    !currentChapter.value ||
    Date.now() < suppressScrollTrackingUntil
  ) {
    return;
  }

  userScrolledSinceRestore = true;

  // rAF 合并：每帧最多做一次 DOM 测量与响应式写入，避免滚动期持续 jank。
  if (scrollRafId === null) {
    scrollRafId = window.requestAnimationFrame(() => {
      scrollRafId = null;
      syncSessionProgressFromViewport();
    });
  }

  if (isCompactViewport.value && mobileChromeVisible.value && !activeDrawer.value) {
    mobileChromeVisible.value = false;
  }
}

function handlePageHide() {
  void preferencesStore.flushPendingPatch();

  if (!hasMeaningfulReadingActivity.value) {
    return;
  }

  void flushProgress("pagehide", {
    keepalive: true,
    force: true,
  });
}

function handleBeforeUnload() {
  if (!hasMeaningfulReadingActivity.value) {
    return;
  }

  const snapshot = captureCurrentProgressSnapshot() ?? sessionProgress.value;
  if (snapshot) {
    saveProgressToLocal(props.bookId, snapshot);
    void flushProgress("beforeunload", { snapshot, keepalive: true, force: true });
  }
}

function handleVisibilityChange() {
  if (document.visibilityState !== "hidden") {
    return;
  }

  if (!hasMeaningfulReadingActivity.value) {
    return;
  }

  // keepalive 请求若页面仍存活会回写同步状态并清理本地备份；
  // 失败时本地备份保留到下次加载参与进度合并（见 loadReader）。
  void flushProgress("visibilitychange", {
    keepalive: true,
    force: true,
  });
}

function handleChapterSelect(chapterIndex: number, keepChrome = false) {
  activeDrawer.value = null;

  if (isCompactViewport.value && !keepChrome) {
    mobileChromeVisible.value = false;
  }

  void openChapter(chapterIndex, {
    syncRoute: true,
    smoothScroll: false,
    restoreCharOffset: 0,
    saveAfterOpen: true,
  });
}

function handlePrevChapter() {
  if (!canGoPrev.value) {
    return;
  }

  handleChapterSelect(currentChapterIndex.value - 1, mobileChromeVisible.value);
}

function handleNextChapter() {
  if (!canGoNext.value) {
    return;
  }

  handleChapterSelect(currentChapterIndex.value + 1, mobileChromeVisible.value);
}

function saveSnapshotBeforeNavigate(reason: string) {
  if (!hasMeaningfulReadingActivity.value) {
    return;
  }

  const snapshot = captureCurrentProgressSnapshot() ?? sessionProgress.value;
  if (!snapshot) {
    return;
  }

  sessionProgress.value = snapshot;
  saveProgressToLocal(props.bookId, snapshot);
  void flushProgress(reason, { snapshot, force: true, keepalive: true });
}

function goBack() {
  saveSnapshotBeforeNavigate("navigate-back");
  void router.push({
    name: "book-detail",
    params: { bookId: props.bookId },
  });
}

function goToBookshelf() {
  saveSnapshotBeforeNavigate("navigate-bookshelf");
  void router.push({ name: "books" });
}
</script>

<style scoped>
.reader-page {
  --reader-font-size: 19px;
  --reader-line-height: 1.95;
   --reader-letter-spacing: 0px;
   --reader-paragraph-spacing: 1;
   --reader-content-width: 72ch;
  --reader-column-max: 960px;
  --reader-rail-width: 64px;
  --reader-float-width: 200px;
  --reader-side-gap: clamp(18px, 2vw, 24px);
  --reader-page-gutter: clamp(18px, 2.2vw, 30px);
  --reader-column-width: min(
    var(--reader-column-max),
    calc(
      100vw - (var(--reader-page-gutter) * 2) - var(--reader-rail-width) - var(--reader-float-width) - (var(--reader-side-gap) * 2)
    )
  );
  min-height: 100dvh;
  padding: var(--reader-page-gutter);
  /* 沉浸阅读风：纯色纸感背景，大面积留白 */
  background: var(--reader-page-bg);
  color: var(--reader-body);
}

.reader-page--light {
  color-scheme: light;
  /* 初华二次元风浅色阅读：微光淡紫护眼底 + 柔和象牙纸白 + 紫金点缀 */
  --reader-page-bg: #F5F3FA;
  --reader-panel-bg: rgba(255, 255, 255, 0.86);
  --reader-panel-border: rgba(124, 92, 230, 0.16);
  --reader-panel-shadow: 0 18px 44px -8px rgba(96, 68, 198, 0.14);
  --reader-paper-bg: #FCFBF9;
  --reader-heading: #231E36;
  --reader-body: #2D2740;
  --reader-muted: #6E6687;
  --reader-accent: #7C5CE6;
  --reader-gold: #D49B35;
  --reader-progress-rail: rgba(124, 92, 230, 0.16);
  --reader-action-bg: rgba(124, 92, 230, 0.07);
  --reader-action-hover: rgba(124, 92, 230, 0.14);
  --reader-settings-bg: rgba(124, 92, 230, 0.05);
  --reader-settings-border: rgba(124, 92, 230, 0.13);
}

.reader-page--dark {
  color-scheme: dark;
  /* 纯色背景兜底，彻底消除渐变 banding 和跨设备渲染差异 */
  background-color: #0D0B14;
  background: var(--reader-page-bg);
  /* 初华二次元风深色阅读：星夜深紫黑底 + 柔炭紫纸面 + 星辉薰衣草点缀 */
  --reader-page-bg: #0D0B14;
  --reader-panel-bg: rgba(27, 23, 43, 0.9);
  --reader-panel-border: rgba(167, 139, 250, 0.14);
  --reader-panel-shadow: 0 20px 56px rgba(0, 0, 0, 0.52);
  --reader-paper-bg: #151221;
  --reader-heading: #F2EEFF;
  --reader-body: #DFD8F0;
  --reader-muted: #9E95B8;
  --reader-accent: #A78BFA;
  --reader-gold: #F0C265;
  --reader-progress-rail: rgba(167, 139, 250, 0.18);
  --reader-action-bg: rgba(167, 139, 250, 0.08);
  --reader-action-hover: rgba(167, 139, 250, 0.16);
  --reader-settings-bg: rgba(167, 139, 250, 0.06);
  --reader-settings-border: rgba(167, 139, 250, 0.13);
}

.reader-page--dark .reader-glass {
  backdrop-filter: none;
}

.reader-shell {
  position: relative;
}

.reader-loading {
  display: grid;
  grid-template-columns: var(--reader-rail-width) minmax(0, var(--reader-column-width)) var(--reader-float-width);
  justify-content: center;
  gap: var(--reader-side-gap);
  align-items: start;
}

.reader-loading__main {
  display: grid;
  gap: 20px;
}

.reader-loading__panel,
.reader-loading__paper {
  padding: 20px;
}

.reader-glass {
  border: 1px solid var(--reader-panel-border);
  border-radius: 18px;
  background: var(--reader-panel-bg);
  box-shadow: var(--reader-panel-shadow);
  backdrop-filter: blur(18px);
  /* 消除 WebKit border-radius 抗锯齿亮边 */
  -webkit-mask-image: -webkit-radial-gradient(white, black);
}

.reader-paper {
  position: relative;
  overflow: hidden;
  width: min(100%, var(--reader-column-width));
  max-width: var(--reader-column-width);
  margin: 0 auto;
  padding: clamp(28px, 4vw, 54px);
  border: none;
  border-radius: 12px;
  background: var(--reader-paper-bg);
  background-clip: padding-box;
}

.reader-page__alert {
  margin-bottom: 22px;
  border-radius: 18px;
}

.reader-rail,
.reader-float {
  position: fixed;
  top: 50%;
  z-index: 24;
  transform: translateY(-50%);
}

.reader-rail {
  left: calc(50% - (var(--reader-column-width) / 2) - var(--reader-rail-width) - var(--reader-side-gap));
  width: var(--reader-rail-width);
}

.reader-float {
  left: calc(50% + (var(--reader-column-width) / 2) + var(--reader-side-gap));
  width: var(--reader-float-width);
}

.reader-rail__panel,
.reader-float__panel {
  width: 100%;
  max-height: calc(100dvh - 48px);
  padding: 16px;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 12px;
  overflow-x: hidden;
  overflow-y: auto;
}

.reader-rail__panel {
  padding: 8px;
  gap: 4px;
  align-items: center;
  border-radius: 999px;
}

.reader-rail__panel,
.reader-rail__actions,
.reader-rail__action,
.reader-float__panel,
.reader-float__actions {
  min-width: 0;
}

.reader-rail__actions,
.reader-float__actions {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.reader-float__actions {
  gap: 8px;
}

.reader-rail__action {
  width: 44px;
  height: 44px;
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 999px;
  background: transparent;
  color: var(--reader-muted);
  cursor: pointer;
  transition:
    background 180ms ease,
    color 180ms ease;
}

.reader-rail__action:hover {
  background: var(--reader-action-hover);
  color: var(--reader-accent);
}

.reader-stage {
  width: 100%;
  min-width: 0;
  display: grid;
  gap: 24px;
}

.reader-stage__hero {
  width: min(100%, var(--reader-column-width));
  max-width: var(--reader-column-width);
  margin: 0 auto;
  display: grid;
  gap: 10px;
  padding-top: 20px;
}

.reader-stage__book {
  margin: 0;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--reader-accent);
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.08em;
}

.reader-stage__book::before {
  content: "✦";
  color: var(--reader-gold, var(--reader-accent));
  font-size: 11px;
}

.reader-stage__title {
  margin: 0;
  color: var(--reader-heading);
  font-family: var(--reader-font-family, var(--font-display));
  font-size: clamp(26px, 3.4vw, 38px);
  font-weight: 700;
  letter-spacing: -0.01em;
  line-height: 1.3;
  text-wrap: balance;
}

.reader-stage__meta {
  margin: 2px 0 0;
  color: color-mix(in srgb, var(--reader-muted) 70%, var(--reader-body) 30%);
  font-size: 14px;
  letter-spacing: 0.02em;
}

.reader-drawer__summary p {
  color: var(--reader-muted);
}

.reader-drawer__summary {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  align-items: baseline;
}

.reader-drawer__summary span,
.reader-float__stat span {
  color: var(--reader-muted);
  font-size: 13px;
}

.reader-drawer__summary strong,
.reader-float__stat strong {
  color: var(--reader-heading);
  font-size: 28px;
  line-height: 1;
}

.reader-content {
  position: relative;
  width: min(100%, var(--reader-content-width));
  max-width: 100%;
  margin: 0 auto;
  color: var(--reader-body);
  font-family: var(--reader-font-family, var(--font-sans));
  font-size: var(--reader-font-size);
  line-height: var(--reader-line-height);
  letter-spacing: var(--reader-letter-spacing);
  word-break: break-word;
  transition: opacity 180ms ease;
}

.reader-content__paragraph {
  margin: 0;
  text-indent: 2em;
  white-space: pre-wrap;
  word-break: break-word;
}

.reader-content__paragraph + .reader-content__paragraph {
  margin-top: calc(var(--reader-font-size) * var(--reader-line-height) * var(--reader-paragraph-spacing));
}

.reader-content__paragraph + .reader-content__image-block,
.reader-content__image-block + .reader-content__paragraph,
.reader-content__image-block + .reader-content__image-block {
  margin-top: calc(var(--reader-font-size) * var(--reader-line-height) * var(--reader-paragraph-spacing));
}

.reader-content__image-block {
  margin: 0;
}

.reader-content__sentinel {
  height: 1px;
  margin-top: calc(var(--reader-font-size) * var(--reader-line-height) * var(--reader-paragraph-spacing));
}

.reader-content__image {
  display: block;
  width: auto;
  max-width: 100%;
  max-height: min(72dvh, 960px);
  margin: 0 auto;
  border-radius: 10px;
  object-fit: contain;
  box-shadow: 0 12px 32px rgba(120, 96, 66, 0.12);
}

.reader-content--dimmed {
  opacity: 0.56;
}

.reader-content--loading {
  display: grid;
  gap: 12px;
}

.reader-paper__chapter-nav {
  margin-top: 28px;
  padding-top: 18px;
  border-top: 1px solid var(--reader-settings-border);
}

.reader-paper__chapter-actions {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.reader-float__panel {
  gap: 14px;
}

.reader-float__stat {
  display: grid;
  gap: 6px;
}

.reader-drawer__summary {
  display: grid;
  gap: 8px;
}

.reader-drawer__summary > div {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 12px;
}

.reader-drawer__surface {
  color: var(--reader-body);
  background: var(--reader-panel-bg);
  padding: 20px;
  min-height: 100%;
  box-sizing: border-box;
}

.reader-drawer__surface--catalog {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  overflow: hidden;
}

.reader-drawer__header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  margin-bottom: 18px;
}

.reader-drawer__title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--reader-heading);
  font-size: 18px;
  font-weight: 800;
}

.reader-drawer__title::before {
  content: "✦";
  color: var(--reader-gold, var(--reader-accent));
  font-size: 13px;
}

.reader-drawer__close {
  display: inline-flex;
  padding: 4px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--reader-muted);
  cursor: pointer;
  transition: background 180ms ease, color 180ms ease;
}

.reader-drawer__close:hover {
  background: var(--reader-action-bg);
  color: var(--reader-heading);
}

.reader-drawer__progress {
  margin-top: 18px;
}

.reader-catalog__list {
  display: block;
  min-height: 0;
  overflow-y: auto;
  padding-right: 12px;
}

/* 虚拟列表轨道：gap 必须与脚本中的 CATALOG_ITEM_GAP(10) 一致，padding 由脚本按窗口计算 */
.reader-catalog__track {
  display: grid;
  gap: 10px;
}

.reader-catalog__list--drawer {
  flex: 1 1 auto;
  max-height: none;
  margin-top: 18px;
}

.reader-catalog__list {
  scrollbar-width: auto;
}

.reader-page--light .reader-catalog__list {
  scrollbar-color: rgba(124, 92, 230, 0.38) transparent;
}

.reader-page--dark .reader-catalog__list {
  scrollbar-color: rgba(167, 139, 250, 0.35) transparent;
}

.reader-catalog__list::-webkit-scrollbar {
  width: 14px;
}

.reader-catalog__list::-webkit-scrollbar-thumb:vertical {
  min-height: 48px;
}

@media (hover: none) {
  .reader-catalog__list::-webkit-scrollbar {
    width: 16px;
  }
}

.reader-catalog__list::-webkit-scrollbar-track {
  background: transparent;
}

.reader-page--light .reader-catalog__list::-webkit-scrollbar-thumb {
  background: rgba(124, 92, 230, 0.38);
  border-radius: 999px;
}

.reader-page--light .reader-catalog__list::-webkit-scrollbar-thumb:hover {
  background: rgba(124, 92, 230, 0.58);
}

.reader-page--dark .reader-catalog__list::-webkit-scrollbar-thumb {
  background: rgba(167, 139, 250, 0.35);
  border-radius: 999px;
}

.reader-page--dark .reader-catalog__list::-webkit-scrollbar-thumb:hover {
  background: rgba(167, 139, 250, 0.55);
}

.reader-catalog__item {
  display: grid;
  /* 固定高度：必须与脚本中的 CATALOG_ITEM_HEIGHT(72) 严格一致，
     虚拟滚动的窗口/padding/定位都按 72 + 10 = 82px 步长计算，高度不一致会导致内容跳动 */
  height: 72px;
  box-sizing: border-box;
  align-content: center;
  gap: 4px;
  padding: 12px 16px;
  border: 1px solid var(--reader-settings-border);
  border-radius: 12px;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
  transition:
    border-color 180ms ease,
    background 180ms ease;
}

.reader-catalog__item:hover {
  border-color: color-mix(in srgb, var(--reader-accent) 24%, transparent);
  background: color-mix(in srgb, var(--reader-accent) 7%, transparent);
}

.reader-catalog__item--active {
  border-color: color-mix(in srgb, var(--reader-accent) 30%, transparent);
  background: color-mix(in srgb, var(--reader-accent) 11%, transparent);
}

.reader-catalog__jump {
  margin-top: 16px;
  padding: 14px 16px;
  border: 1px solid var(--reader-settings-border);
  border-radius: 12px;
  background: var(--reader-settings-bg);
}

.reader-catalog__jump-label {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin-bottom: 10px;
}

.reader-catalog__jump-label span {
  color: var(--reader-muted);
  font-size: 13px;
}

.reader-catalog__jump-label strong {
  color: var(--reader-heading);
  font-size: 14px;
  font-weight: 600;
}

.reader-catalog__index {
  color: var(--reader-muted);
  font-size: 12px;
  line-height: 1.2;
}

.reader-catalog__title {
  overflow: hidden;
  color: var(--reader-heading);
  line-height: 1.4;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.reader-settings {
  display: grid;
  gap: 16px;
}

.reader-settings__group {
  display: grid;
  gap: 14px;
  padding: 18px;
  border: 1px solid var(--reader-settings-border);
  border-radius: 14px;
  background: var(--reader-settings-bg);
}

.reader-settings__label-row {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  align-items: baseline;
}

.reader-settings__theme-mode {
  color: var(--reader-muted);
  font-size: 13px;
}

.reader-settings__label-row span {
  color: var(--reader-muted);
  font-size: 13px;
}

.reader-settings__label-row strong {
  color: var(--reader-heading);
  font-size: 16px;
}

@media (max-width: 1320px) {
  .reader-page {
    --reader-float-width: 188px;
    --reader-side-gap: 18px;
  }
}

@media (max-width: 1120px) {
  .reader-page {
    --reader-float-width: 176px;
  }

  .reader-float__panel {
    padding: 14px;
  }
}

@media (max-width: 980px) {
  .reader-page {
    --reader-column-width: 100%;
    padding: 0;
  }

  .reader-shell,
  .reader-loading {
    grid-template-columns: 1fr;
    gap: 0;
  }

  .reader-loading__panel--rail,
  .reader-loading__panel--float {
    display: none;
  }

  .reader-loading__main {
    padding: 18px;
  }

  .reader-stage {
    min-height: 100dvh;
    gap: 18px;
  }

  .reader-stage__hero,
  .reader-paper {
    width: auto;
    max-width: none;
  }

  .reader-stage__hero {
    padding: 26px 18px 0;
  }

  /* 移动端隐藏顶部进度信息块，进度计算与同步不受影响 */
  .reader-stage__stat {
    display: none;
  }

  .reader-paper {
    margin: 0 10px;
    padding: 26px 20px 30px;
  }

  .reader-float {
    position: fixed;
    top: auto;
    left: 14px;
    right: 14px;
    bottom: calc(14px + env(safe-area-inset-bottom, 0px));
    z-index: 30;
    width: auto;
    max-width: 460px;
    margin: 0 auto;
    opacity: 0;
    pointer-events: none;
    transform: translateY(12px);
    transition:
      opacity 180ms ease,
      transform 180ms ease;
  }

  .reader-float--active {
    opacity: 1;
    pointer-events: auto;
    transform: translateY(0);
  }

  .reader-float__panel {
    padding: 12px 14px;
    gap: 10px;
  }

  .reader-float__stat {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
  }

  .reader-float__stat strong {
    font-size: 16px;
  }

  .reader-float__actions {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }

  .reader-float__actions :deep(button) {
    min-height: 38px;
    font-size: 13px;
  }

  .reader-rail {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    z-index: 30;
    width: auto;
    padding: calc(env(safe-area-inset-top, 0px) + 10px) 12px 0;
    opacity: 0;
    pointer-events: none;
    transform: translateY(-100%);
    transition:
      opacity 180ms ease,
      transform 200ms ease;
  }

  /* 手机端：顶部通栏（按钮 + 当前章节名），不再以小胶囊压在标题上；实心背景，正文不透出 */
  .reader-rail .reader-rail__panel {
    width: 100%;
    max-width: 460px;
    margin: 0 auto;
    padding: 4px 6px;
    background: var(--reader-paper-bg);
    backdrop-filter: none;
    -webkit-mask-image: none;
  }

  .reader-rail__panel,
  .reader-rail__actions {
    flex-direction: row;
    align-items: center;
  }

  .reader-rail__actions {
    gap: 2px;
  }

  .reader-rail__title {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    padding: 0 6px;
    color: var(--reader-heading);
    font-size: 14px;
    font-weight: 600;
    text-align: center;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .reader-rail--active {
    opacity: 1;
    pointer-events: auto;
    transform: translateY(0);
  }

  /* 底部进度栏实心背景，避免正文透出 */
  .reader-float .reader-float__panel {
    background: var(--reader-paper-bg);
    backdrop-filter: none;
    -webkit-mask-image: none;
  }
}

@media (max-width: 720px) {
  .reader-stage__title {
    font-size: clamp(24px, 7vw, 32px);
  }

  .reader-content {
    width: var(--reader-content-width-mobile);
  }

  .reader-drawer__summary {
    display: grid;
    gap: 8px;
  }
}

.reader-drawer {
  position: fixed;
  inset: 0;
  z-index: 100;
}

.reader-drawer__backdrop {
  position: absolute;
  inset: 0;
  background: rgba(28, 25, 21, 0.42);
}

.reader-drawer__panel {
  position: absolute;
  top: 0;
  left: 0;
  height: 100%;
  overflow-y: auto;
  border-right: 1px solid var(--reader-panel-border);
  background: var(--reader-panel-bg);
}

.reader-drawer__panel--catalog {
  overflow: hidden;
}

.reader-drawer__panel,
.reader-catalog__list {
  overscroll-behavior: contain;
}

/* 设置面板：去掉深色遮罩并靠右显示，调节时能看到正文实时变化 */
.reader-drawer--settings .reader-drawer__backdrop {
  background: transparent;
}

.reader-drawer--settings .reader-drawer__panel {
  left: auto;
  right: 0;
  border-right: none;
  border-left: 1px solid var(--reader-panel-border);
  box-shadow: -18px 0 48px rgba(0, 0, 0, 0.18);
}

.reader-drawer-enter-from.reader-drawer--settings .reader-drawer__panel,
.reader-drawer-leave-to.reader-drawer--settings .reader-drawer__panel {
  transform: translateX(100%);
}

@media (max-width: 980px) {
  /* 手机端设置为底部弹层，只占下半屏，焦点线附近的正文始终可见 */
  .reader-drawer--settings .reader-drawer__panel {
    top: auto;
    bottom: 0;
    left: 0;
    right: 0;
    height: auto;
    max-height: min(58dvh, 560px);
    border-left: none;
    border-top: 1px solid var(--reader-panel-border);
    border-radius: 20px 20px 0 0;
    box-shadow: 0 -18px 48px rgba(0, 0, 0, 0.22);
  }

  .reader-drawer--settings .reader-drawer__surface {
    padding: 16px 16px calc(16px + env(safe-area-inset-bottom, 0px));
  }

  .reader-drawer--settings .reader-settings {
    gap: 10px;
  }

  .reader-drawer--settings .reader-settings__group {
    gap: 10px;
    padding: 12px 14px;
  }

  .reader-drawer-enter-from.reader-drawer--settings .reader-drawer__panel,
  .reader-drawer-leave-to.reader-drawer--settings .reader-drawer__panel {
    transform: translateY(100%);
  }
}

.reader-drawer-enter-active,
.reader-drawer-leave-active {
  transition: opacity 280ms ease;
}

.reader-drawer-enter-from,
.reader-drawer-leave-to {
  opacity: 0;
}

.reader-drawer-enter-active .reader-drawer__panel,
.reader-drawer-leave-active .reader-drawer__panel {
  transition: transform 280ms ease;
}

.reader-drawer-enter-from .reader-drawer__panel,
.reader-drawer-leave-to .reader-drawer__panel {
  transform: translateX(-100%);
}

.reader-progress-bar {
  width: 100%;
  height: 5px;
  border-radius: 999px;
  background: var(--reader-progress-rail);
  overflow: hidden;
}

.reader-progress-bar__fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, var(--reader-accent) 0%, var(--reader-gold, var(--reader-accent)) 100%);
  transition: width 300ms ease;
}

.reader-radio {
  display: inline-flex;
  align-items: center;
  padding: 8px 14px;
  border: 1px solid var(--reader-panel-border);
  border-radius: 14px;
  background: var(--reader-action-bg);
  color: var(--reader-muted);
  font-size: 13px;
  cursor: pointer;
  transition: all 180ms ease;
}

.reader-radio:hover {
  background: var(--reader-action-hover);
}

.reader-radio--active {
  border-color: color-mix(in srgb, var(--reader-accent) 40%, transparent);
  background: color-mix(in srgb, var(--reader-accent) 14%, transparent);
  color: var(--reader-accent);
  font-weight: 600;
}

.reader-radio input {
  position: absolute;
  opacity: 0;
}

</style>
