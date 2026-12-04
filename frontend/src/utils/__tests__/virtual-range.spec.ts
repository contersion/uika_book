import { describe, expect, it } from "vitest";

import { computeCenteredScrollTop, computeVirtualRange } from "../virtual-range";

describe("computeVirtualRange", () => {
  it("按滚动位置与 overscan 计算窗口", () => {
    // step 82，视口 400 → 可见 ceil(400/82)+1 = 6 项
    expect(computeVirtualRange(0, 400, 1000, 82, 8)).toEqual({ start: 0, end: 14 });
    expect(computeVirtualRange(82 * 100, 400, 1000, 82, 8)).toEqual({ start: 92, end: 114 });
  });

  it("窗口不越界", () => {
    expect(computeVirtualRange(82 * 998, 400, 1000, 82, 8)).toEqual({ start: 990, end: 1000 });
    // 列表变短后 scrollTop 超出范围
    expect(computeVirtualRange(82 * 5000, 400, 10, 82, 8)).toEqual({ start: 10, end: 10 });
    expect(computeVirtualRange(0, 400, 0, 82, 8)).toEqual({ start: 0, end: 0 });
  });
});

describe("computeCenteredScrollTop", () => {
  it("让目标项居中且不小于 0", () => {
    expect(computeCenteredScrollTop(100, 82, 72, 400)).toBe(100 * 82 - (400 - 72) / 2);
    expect(computeCenteredScrollTop(1, 82, 72, 400)).toBe(0);
  });
});
