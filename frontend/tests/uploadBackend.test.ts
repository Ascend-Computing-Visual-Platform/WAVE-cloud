import { afterEach, describe, expect, it, vi } from "vitest";
import { AxiosError } from "axios";
import {
  retryAfterSeconds,
  withRateLimitRetry,
} from "@/pages/Projects/upload/uploadBackend";

function axiosError(status: number, headers: Record<string, string> = {}): AxiosError {
  return new AxiosError(
    "request failed",
    undefined,
    undefined,
    undefined,
    {
      status,
      statusText: "",
      headers,
      data: {},
      config: {},
    } as never,
  );
}

afterEach(() => {
  vi.useRealTimers();
});

describe("retryAfterSeconds", () => {
  it("reads Retry-After header from a 429 error", () => {
    expect(retryAfterSeconds(axiosError(429, { "retry-after": "2" }))).toBe(2);
  });

  it("falls back to 1 second for 429 without a header", () => {
    expect(retryAfterSeconds(axiosError(429))).toBe(1);
  });

  it("falls back to 1 second for an invalid Retry-After value", () => {
    expect(retryAfterSeconds(axiosError(429, { "retry-after": "abc" }))).toBe(1);
  });

  it("returns null for non-429 statuses", () => {
    expect(retryAfterSeconds(axiosError(500))).toBeNull();
    expect(retryAfterSeconds(axiosError(400))).toBeNull();
  });

  it("returns null for non-axios errors", () => {
    expect(retryAfterSeconds(new Error("boom"))).toBeNull();
    expect(retryAfterSeconds("boom")).toBeNull();
  });
});

describe("withRateLimitRetry", () => {
  it("retries after 429 and succeeds once the window clears", async () => {
    vi.useFakeTimers();
    const run = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(axiosError(429, { "retry-after": "1" }))
      .mockRejectedValueOnce(axiosError(429, { "retry-after": "1" }))
      .mockResolvedValueOnce("ok");
    const onThrottle = vi.fn();

    const pending = withRateLimitRetry(run, onThrottle);
    const assertion = expect(pending).resolves.toBe("ok");
    await vi.advanceTimersByTimeAsync(10_000);
    await assertion;
    expect(run).toHaveBeenCalledTimes(3);
    expect(onThrottle).toHaveBeenCalledTimes(2);
  });

  it("re-throws non-429 errors immediately without retrying", async () => {
    vi.useFakeTimers();
    const run = vi.fn<() => Promise<string>>().mockRejectedValue(new Error("boom"));
    const onThrottle = vi.fn();

    const pending = withRateLimitRetry(run, onThrottle);
    const assertion = expect(pending).rejects.toThrow("boom");
    await vi.advanceTimersByTimeAsync(5_000);
    await assertion;
    expect(run).toHaveBeenCalledTimes(1);
    expect(onThrottle).not.toHaveBeenCalled();
  });

  it("gives up after the retry budget is exhausted", async () => {
    vi.useFakeTimers();
    const run = vi
      .fn<() => Promise<string>>()
      .mockRejectedValue(axiosError(429, { "retry-after": "1" }));
    const onThrottle = vi.fn();

    const pending = withRateLimitRetry(run, onThrottle);
    const assertion = expect(pending).rejects.toMatchObject({ response: { status: 429 } });
    await vi.advanceTimersByTimeAsync(10 * 60 * 60 * 1000); // 10h, far beyond budget
    await assertion;
    expect(onThrottle).toHaveBeenCalled();
  });

  it("works without an onThrottle callback", async () => {
    vi.useFakeTimers();
    const run = vi
      .fn<() => Promise<number>>()
      .mockRejectedValueOnce(axiosError(429))
      .mockResolvedValueOnce(42);

    const pending = withRateLimitRetry(run);
    const assertion = expect(pending).resolves.toBe(42);
    await vi.advanceTimersByTimeAsync(10_000);
    await assertion;
    expect(run).toHaveBeenCalledTimes(2);
  });
});
