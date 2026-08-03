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

  it("parses CRLF blocks with repeated data lines and rejects malformed structured events", () => {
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
  });

  it("reduces incremental mission state and preserves unique verification evidence", () => {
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

    expect(state?.mission).toMatchObject({ goal: "标注安全帽", current_step: "verify" });
    expect(state?.verification?.evidence).toEqual([
      { reason: "first read" },
      { reason: "second read" },
    ]);
  });

  it("handles byte-split CRLF events and calls done exactly once", async () => {
    const encoded = new TextEncoder();
    const payload = "event: mission\r\ndata: {\"mission\":{\"goal\":\"x\"},\"readiness\":[]}\r\n\r\nevent: done\r\ndata: {\"status\":\"completed\"}\r\n\r\n";
    const chunks = [encoded.encode(payload.slice(0, 17)), encoded.encode(payload.slice(17, 54)), encoded.encode(payload.slice(54))];
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        chunks.forEach((chunk) => controller.enqueue(chunk));
        controller.close();
      },
    });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(stream, { status: 200 })));
    const events: string[] = [];
    let doneCalls = 0;

    await new Promise<void>((resolve, reject) => {
      streamCopilotMessage(
        "session-1",
        "hello",
        { workspace_slug: "workspace" },
        (event) => events.push(event.type),
        () => {
          doneCalls += 1;
          resolve();
        },
        reject,
      );
    });

    expect(events).toEqual(["mission", "done"]);
    expect(doneCalls).toBe(1);
    expect(fetch).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ body: JSON.stringify({ content: "hello", context: { workspace_slug: "workspace" } }) }),
    );
  });
});
