import { afterEach, describe, expect, it, vi } from "vitest";
import {
  parseCopilotSseBlock,
  reduceCopilotEvent,
} from "@/lib/copilotEventState";
import { streamCopilotMessage } from "@/api/copilot";

describe("Copilot SSE transport", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("parses real flattened navigation and a final mission without readiness", () => {
    expect(
      parseCopilotSseBlock(
        'event: mission\r\ndata: {"mission":{"goal":"标注"},\r\ndata: "readiness":[]}\r\n\r\n',
      ),
    ).toEqual({
      type: "mission",
      mission: { goal: "标注" },
      readiness: [],
    });
    expect(parseCopilotSseBlock("event: approval_required\ndata: {}\n\n")).toEqual({
      type: "error",
      message: "Agent 事件格式无效",
      recoverable: true,
    });
    expect(parseCopilotSseBlock('event: navigation\ndata: {"type":"navigation","path":"/annotate/project"}\n\n')).toEqual({
      type: "navigation",
      navigation: { path: "/annotate/project" },
    });
    expect(parseCopilotSseBlock('event: mission\ndata: {"mission":{"status":"completed"}}\n\n')).toEqual({
      type: "mission",
      mission: { status: "completed" },
    });
  });

  it("reduces incremental mission state, navigation, and repeated verification evidence", () => {
    let state = reduceCopilotEvent(null, {
      type: "mission",
      mission: { goal: "标注安全帽", current_step: "scope" },
      readiness: [],
    });
    state = reduceCopilotEvent(state, {
      type: "verification",
      verification: { verified: false, evidence: [{ reason: "first read" }] },
    });
    state = reduceCopilotEvent(state, {
      type: "mission",
      mission: { current_step: "verify" },
      readiness: [{ code: "scope_resolved", passed: true, blocking: false, message: "ok" }],
    });
    state = reduceCopilotEvent(state, {
      type: "verification",
      verification: { verified: false, evidence: [{ reason: "first read" }, { reason: "second read" }] },
    });
    state = reduceCopilotEvent(state, {
      type: "mission",
      mission: { status: "completed" },
    });
    state = reduceCopilotEvent(state, {
      type: "navigation",
      navigation: { path: "/annotate/project" },
    });

    expect(state?.mission).toMatchObject({ goal: "标注安全帽", current_step: "verify" });
    expect(state?.verification?.evidence).toEqual([
      { reason: "first read" },
      { reason: "first read" },
      { reason: "second read" },
    ]);
    expect(state?.readiness).toEqual([{ code: "scope_resolved", passed: true, blocking: false, message: "ok" }]);
    expect(state?.navigation).toEqual({ path: "/annotate/project" });
  });

  it("flushes an unterminated UTF-8 EOF block and keeps repeated messages", async () => {
    const encoded = new TextEncoder();
    const payload = "event: message\r\ndata: {\"message\":\"中文\"}\r\n\r\nevent: message\r\ndata: {\"message\":\"中文\"}\r\n\r\nevent: done\r\ndata: {\"status\":\"completed\"}";
    const bytes = encoded.encode(payload);
    const chineseStart = bytes.findIndex((byte, index) => byte === 0xe4 && bytes[index + 1] === 0xb8);
    const chunks = [bytes.slice(0, chineseStart + 1), bytes.slice(chineseStart + 1)];
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        chunks.forEach((chunk) => controller.enqueue(chunk));
        controller.close();
      },
    });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(stream, { status: 200 })));
    const events: Array<{ type: string; message?: string }> = [];
    let doneCalls = 0;

    await new Promise<void>((resolve, reject) => {
      streamCopilotMessage(
        "session-1",
        "hello",
        { workspace_slug: "workspace" },
        (event) => events.push(event),
        () => {
          doneCalls += 1;
          resolve();
        },
        reject,
      );
    });

    expect(events).toEqual([
      { type: "message", message: "中文" },
      { type: "message", message: "中文" },
      { type: "done", status: "completed" },
    ]);
    expect(doneCalls).toBe(1);
    expect(fetch).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ body: JSON.stringify({ content: "hello", context: { workspace_slug: "workspace" } }) }),
    );
  });
});
