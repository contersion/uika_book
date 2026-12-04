import { ref } from "vue";

import { booksApi } from "../api/books";
import { buildApiUrl } from "../api/client";
import type { ReadingProgress, ReadingProgressPayload } from "../types/api";
import { authTokenStorage } from "../utils/token";

export type ProgressSnapshot = ReadingProgressPayload;
export type ProgressSyncState = "idle" | "pending" | "syncing" | "error";

/** 阅读期间的云端同步节流间隔。 */
export const PROGRESS_THROTTLE_MS = 5000;
const PERSIST_LOCAL_DEBOUNCE_MS = 300;

export function toProgressSnapshot(
  source: Pick<ReadingProgress, "chapter_index" | "char_offset" | "percent" | "updated_at">,
): ProgressSnapshot {
  return {
    chapter_index: source.chapter_index,
    char_offset: source.char_offset,
    percent: source.percent,
    updated_at: source.updated_at,
  };
}

function getLocalProgressKey(bookId: number) {
  return `reader:progress:${bookId}`;
}

export function saveProgressToLocal(bookId: number, snapshot: ProgressSnapshot) {
  if (typeof window === "undefined") return;
  try {
    // 只写 localStorage；读取端保留 sessionStorage fallback 以兼容旧版本写入的数据。
    localStorage.setItem(getLocalProgressKey(bookId), JSON.stringify(snapshot));
  } catch {
    // ignore
  }
}

export function loadProgressFromLocal(bookId: number): ProgressSnapshot | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(getLocalProgressKey(bookId))
      || localStorage.getItem(getLocalProgressKey(bookId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ProgressSnapshot>;
    if (
      typeof parsed.chapter_index !== "number" ||
      typeof parsed.char_offset !== "number" ||
      typeof parsed.percent !== "number" ||
      typeof parsed.updated_at !== "string"
    ) {
      return null;
    }
    return parsed as ProgressSnapshot;
  } catch {
    return null;
  }
}

export function clearProgressLocal(bookId: number) {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(getLocalProgressKey(bookId));
    sessionStorage.removeItem(getLocalProgressKey(bookId));
  } catch {
    // ignore
  }
}

interface UseReaderProgressSyncOptions {
  bookId: () => number;
  /** 测量当前视口进度；无法测量时返回 null。 */
  captureSnapshot: () => ProgressSnapshot | null;
  /** 是否允许调度同步（如正文已加载）。 */
  canSync: () => boolean;
}

/**
 * 阅读进度同步：内存态 → localStorage 防抖备份 → 云端节流同步，
 * 页面隐藏/卸载时走 keepalive。云端以 updated_at 做 last-write-wins。
 */
export function useReaderProgressSync(options: UseReaderProgressSyncOptions) {
  /** 已确认的进度（云端或合并后的本地）。 */
  const progress = ref<ProgressSnapshot | null>(null);
  /** 本次会话中的最新进度。 */
  const sessionProgress = ref<ProgressSnapshot | null>(null);
  const syncState = ref<ProgressSyncState>("idle");
  const hasMeaningfulReadingActivity = ref(false);

  let progressSaveTimer: ReturnType<typeof setTimeout> | null = null;
  let persistLocalTimer: ReturnType<typeof setTimeout> | null = null;
  let saveInFlight = false;
  let queuedSnapshot: ProgressSnapshot | null = null;
  let lastSavedProgressKey = "";

  function getProgressKey(snapshot: Pick<ProgressSnapshot, "chapter_index" | "char_offset">) {
    return `${options.bookId()}:${snapshot.chapter_index}:${snapshot.char_offset}`;
  }

  function clearScheduledSync() {
    if (progressSaveTimer) {
      clearTimeout(progressSaveTimer);
      progressSaveTimer = null;
    }
  }

  function clearPersistLocalTimer() {
    if (persistLocalTimer !== null) {
      clearTimeout(persistLocalTimer);
      persistLocalTimer = null;
    }
  }

  /** 新书加载时重置同步状态。 */
  function reset(initialProgress: ProgressSnapshot | null = null) {
    clearScheduledSync();
    clearPersistLocalTimer();
    queuedSnapshot = null;
    progress.value = initialProgress;
    sessionProgress.value = null;
    hasMeaningfulReadingActivity.value = false;
    syncState.value = "idle";
    lastSavedProgressKey = initialProgress ? getProgressKey(initialProgress) : "";
  }

  function scheduleSync() {
    if (typeof window === "undefined" || !options.canSync()) {
      return;
    }
    if (syncState.value !== "syncing") {
      syncState.value = "pending";
    }
    if (progressSaveTimer) {
      return;
    }
    progressSaveTimer = setTimeout(() => {
      progressSaveTimer = null;
      void flush("throttled");
    }, PROGRESS_THROTTLE_MS);
  }

  // 滚动停止后才写 localStorage：滚动期间只更新内存态，避免每帧写存储。
  function schedulePersistLocal(snapshot: ProgressSnapshot) {
    if (typeof window === "undefined") {
      return;
    }
    clearPersistLocalTimer();
    const bookId = options.bookId();
    persistLocalTimer = setTimeout(() => {
      persistLocalTimer = null;
      saveProgressToLocal(bookId, snapshot);
    }, PERSIST_LOCAL_DEBOUNCE_MS);
  }

  /** 视口进度变化（滚动、切章、排版变化后）时调用。 */
  function recordSnapshot(snapshot: ProgressSnapshot, meaningful = true) {
    if (meaningful) {
      hasMeaningfulReadingActivity.value = true;
    }
    sessionProgress.value = snapshot;
    schedulePersistLocal(snapshot);
    if (meaningful) {
      scheduleSync();
    }
  }

  function keepaliveSave(snapshot: ProgressSnapshot) {
    if (typeof window === "undefined") {
      return;
    }
    const snapshotKey = getProgressKey(snapshot);
    if (snapshotKey === lastSavedProgressKey) {
      return;
    }

    const bookId = options.bookId();
    const headers = new Headers({ "Content-Type": "application/json" });
    const token = authTokenStorage.get();
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }

    // 乐观标记：visibilitychange 与 pagehide 往往连续触发，避免同一进度重复 PUT。
    lastSavedProgressKey = snapshotKey;

    void fetch(buildApiUrl(`/api/books/${bookId}/progress`), {
      method: "PUT",
      headers,
      body: JSON.stringify(snapshot),
      keepalive: true,
    })
      .then((response) => {
        if (!response.ok) {
          if (lastSavedProgressKey === snapshotKey) lastSavedProgressKey = "";
          return;
        }
        // 页面仍存活（如仅切到后台）时能拿到结果：同步 UI 状态并清理已落库的本地备份。
        if (lastSavedProgressKey === snapshotKey && options.bookId() === bookId) {
          progress.value = snapshot;
          if (syncState.value !== "syncing") {
            syncState.value = "idle";
          }
          const latest = sessionProgress.value;
          if (!latest || getProgressKey(latest) === snapshotKey) {
            clearProgressLocal(bookId);
          }
        }
      })
      // 离线等情况失败时静默：本地备份仍在，下次加载参与合并；不能冒泡成全局错误提示。
      .catch(() => {
        if (lastSavedProgressKey === snapshotKey) lastSavedProgressKey = "";
      });
  }

  async function flush(
    _reason: string,
    flushOptions: { snapshot?: ProgressSnapshot | null; keepalive?: boolean; force?: boolean } = {},
  ) {
    const snapshot = flushOptions.snapshot ?? sessionProgress.value ?? options.captureSnapshot();
    if (!snapshot) {
      return;
    }

    sessionProgress.value = snapshot;
    const snapshotKey = getProgressKey(snapshot);

    if (!flushOptions.force && snapshotKey === lastSavedProgressKey) {
      if (syncState.value !== "error") {
        syncState.value = "idle";
      }
      return;
    }

    clearScheduledSync();

    if (flushOptions.keepalive) {
      keepaliveSave(snapshot);
      return;
    }

    if (saveInFlight) {
      queuedSnapshot = snapshot;
      return;
    }

    saveInFlight = true;
    syncState.value = "syncing";
    const bookId = options.bookId();

    try {
      const saved = await booksApi.saveProgress(bookId, snapshot);
      if (options.bookId() !== bookId) {
        return;
      }
      progress.value = toProgressSnapshot(saved);
      sessionProgress.value = toProgressSnapshot(saved);
      lastSavedProgressKey = getProgressKey(saved);
      syncState.value = "idle";
      clearProgressLocal(bookId);
    } catch {
      syncState.value = "error";
    } finally {
      saveInFlight = false;

      if (queuedSnapshot) {
        const nextSnapshot = queuedSnapshot;
        queuedSnapshot = null;
        if (getProgressKey(nextSnapshot) !== lastSavedProgressKey) {
          void flush("queued", { snapshot: nextSnapshot, force: true });
        }
      }
    }
  }

  function dispose() {
    clearScheduledSync();
    clearPersistLocalTimer();
  }

  return {
    progress,
    sessionProgress,
    syncState,
    hasMeaningfulReadingActivity,
    reset,
    recordSnapshot,
    flush,
    keepaliveSave,
    dispose,
  };
}
