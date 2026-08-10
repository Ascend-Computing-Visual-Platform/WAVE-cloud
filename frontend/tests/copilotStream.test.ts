import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { streamCopilotMessage as StreamCopilotMessageFn } from "@/api/copilot";

// 根 .env 设置了 VITE_USE_MOCK=true（vitest envDir 指向仓库根），
// 而本测试验证的是真实 SSE 解析分支。这里强制关闭 mock 并动态导入，
// 确保 useMock 在模块加载时为 false。
let streamCopilotMessage: typeof StreamCopilotMessageFn;

beforeEach(async () => {
  vi.stubEnv("VITE_USE_MOCK", "false");
  const mod = await import("@/api/copilot");
  streamCopilotMessage = mod.streamCopilotMessage;
});

describe("streamCopilotMessage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    localStorage.clear();
  });

  it("handles CRLF SSE and completes exactly once", async () => {
    const payload = [
      'event: token\r\ndata: {"token":"ok"}\r\n\r\n',
      'event: done\r\ndata: {"status":"completed"}\r\n\r\n',
    ].join("");
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(payload));
        controller.close();
      },
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(() =>
        Promise.resolve(
          new Response(stream, {
            status: 200,
            headers: { "Content-Type": "text/event-stream" },
          }),
        ),
      ),
    );
    const onEvent = vi.fn();
    const onDone = vi.fn();
    const onError = vi.fn();

    streamCopilotMessage("session-1", "hello", onEvent, onDone, onError);
    await vi.waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));

    expect(onDone).toHaveBeenCalledWith("completed");
    expect(onEvent).toHaveBeenCalledWith("token", { token: "ok" });
    expect(onError).not.toHaveBeenCalled();
  });

  it("settles an aborted stream once without reporting completion or error", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((_url: string, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException("aborted", "AbortError"));
          });
        }),
      ),
    );
    const onDone = vi.fn();
    const onError = vi.fn();
    const cancel = streamCopilotMessage(
      "session-1",
      "hello",
      vi.fn(),
      onDone,
      onError,
    );

    cancel();
    cancel();

    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledWith("aborted");
    expect(onError).not.toHaveBeenCalled();
  });
});
