import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ApiUserPreferencesPatchRequest, ApiUserPreferencesResponse } from "../../types/api";
import { usePreferencesStore } from "../preferences";

const { patchMock } = vi.hoisted(() => ({
  patchMock: vi.fn<(patch: ApiUserPreferencesPatchRequest) => Promise<ApiUserPreferencesResponse>>(),
}));

vi.mock("../../api/preferences", () => ({
  preferencesApi: {
    get: vi.fn(),
    patch: (patch: ApiUserPreferencesPatchRequest) => patchMock(patch),
  },
}));

function buildResponse(fontSize: number): ApiUserPreferencesResponse {
  return {
    has_saved_preferences: true,
    preferences: {
      version: 1,
      bookshelf: { sort: "created_at", search: "", group_id: null, page: 1, page_size: null },
      reader: {
        font_size: fontSize,
        line_height: 1.95,
        letter_spacing: 0,
        paragraph_spacing: 1,
        content_width: 72,
        theme: "light",
        theme_color: "#7c5ce6",
        border_radius: "soft",
        font_family: "lxgwwenkai",
      },
    },
  } as unknown as ApiUserPreferencesResponse;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

describe("preferences store flushPendingPatch", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    patchMock.mockReset();
  });

  it("请求在途时产生的改动会在其结束后补发，且旧响应不会覆盖本地新值", async () => {
    const store = usePreferencesStore();
    const first = deferred<ApiUserPreferencesResponse>();
    patchMock.mockImplementationOnce(() => first.promise);
    patchMock.mockImplementationOnce(async () => buildResponse(24));

    store.patchReader({ fontSize: 20 }, 0);
    expect(patchMock).toHaveBeenCalledTimes(1);

    // 第一个请求尚未返回时用户继续拖动滑块
    store.patchReader({ fontSize: 24 }, 0);
    const secondFlush = store.flushPendingPatch();

    first.resolve(buildResponse(20));
    await secondFlush;

    expect(patchMock).toHaveBeenCalledTimes(2);
    expect(patchMock.mock.calls[1][0]).toEqual({ reader: { font_size: 24 } });
    expect(store.reader.fontSize).toBe(24);
  });

  it("旧响应返回时若仍有待发改动，保留本地值", async () => {
    const store = usePreferencesStore();
    const first = deferred<ApiUserPreferencesResponse>();
    patchMock.mockImplementationOnce(() => first.promise);

    store.patchReader({ fontSize: 20 }, 0);
    // 走默认防抖：不立即发送，pendingPatch 非空
    vi.useFakeTimers();
    store.patchReader({ fontSize: 26 });
    first.resolve(buildResponse(20));
    await first.promise;
    await Promise.resolve();
    await Promise.resolve();

    expect(store.reader.fontSize).toBe(26);
    vi.useRealTimers();
  });
});
