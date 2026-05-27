import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { formatRelativeTime } from "@/lib/formatRelativeTime";

describe("formatRelativeTime", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-05-24T12:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns 刚刚 for null or invalid iso", () => {
    expect(formatRelativeTime(null)).toBe("刚刚");
    expect(formatRelativeTime("not-a-date")).toBe("刚刚");
  });

  it("formats minutes and hours", () => {
    expect(formatRelativeTime("2026-05-24T11:50:00Z")).toBe("约 10 分钟前");
    expect(formatRelativeTime("2026-05-24T10:00:00Z")).toBe("约 2 小时前");
  });

  it("formats days months and years", () => {
    expect(formatRelativeTime("2026-05-20T12:00:00Z")).toBe("约 4 天前");
    expect(formatRelativeTime("2026-02-24T12:00:00Z")).toBe("约 2 个月前");
    expect(formatRelativeTime("2024-05-24T12:00:00Z")).toBe("约 2 年前");
  });
});
