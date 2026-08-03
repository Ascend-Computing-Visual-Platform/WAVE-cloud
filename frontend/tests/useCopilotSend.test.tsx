import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  createCopilotSession: vi.fn(),
  getCopilotSession: vi.fn(),
  sendCopilotMessage: vi.fn(),
  streamCopilotMessage: vi.fn(),
}));

vi.mock("@/api/copilot", () => api);

import { useCopilotSend } from "@/hooks/useCopilotSend";

const session = {
  id: "copilot-1",
  status: "active",
  graph_thread_id: "thread-1",
  pipeline_config: {},
  messages: [],
  annotation_state: { verification: { verified: false, evidence: [{ reason: "persisted" }] } },
};

const sessionB = {
  ...session,
  id: "copilot-2",
  graph_thread_id: "thread-2",
  annotation_state: { mission: { goal: "第二个会话" } },
};

describe("useCopilotSend", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.createCopilotSession.mockResolvedValue(session);
    api.getCopilotSession.mockResolvedValue(session);
    api.sendCopilotMessage.mockResolvedValue({ status: "completed" });
  });

  it("sends turn context on the synchronous path and refreshes the persisted session", async () => {
    const { result } = renderHook(() => useCopilotSend());

    await act(async () => {
      await result.current.send("更新模板", {
        stream: false,
        context: { workspace_slug: "workspace", project_slug: "project" },
      });
    });

    expect(api.sendCopilotMessage).toHaveBeenCalledWith(
      "copilot-1",
      "更新模板",
      { workspace_slug: "workspace", project_slug: "project" },
    );
    expect(api.getCopilotSession).toHaveBeenCalledWith("copilot-1");
  });

  it("reduces live stream events, refreshes on completion, and cancellation keeps persisted state", async () => {
    let emit: ((event: { type: string; [key: string]: unknown }) => void) | undefined;
    const abort = vi.fn();
    api.streamCopilotMessage.mockImplementation(
      (_id: string, _text: string, _context: unknown, onEvent: typeof emit) => {
        emit = onEvent;
        return abort;
      },
    );
    const { result } = renderHook(() => useCopilotSend("copilot-1"));
    await waitFor(() => expect(result.current.session?.id).toBe("copilot-1"));
    let sending: Promise<string | null>;
    act(() => {
      sending = result.current.send("检查标注", { context: { workspace_slug: "workspace" } });
    });
    await waitFor(() => expect(emit).toBeDefined());
    act(() => emit?.({ type: "verification", verification: { verified: false, evidence: [{ reason: "live" }] } }));
    act(() => emit?.({ type: "verification", verification: { verified: false, evidence: [{ reason: "live" }] } }));
    expect(result.current.annotationState?.verification?.evidence).toEqual([
      { reason: "persisted" },
      { reason: "live" }, { reason: "live" },
    ]);
    expect(result.current.liveEvents).toHaveLength(2);

    act(() => result.current.cancel());
    expect(abort).toHaveBeenCalledOnce();
    expect(result.current.liveEvents).toEqual([]);
    expect(result.current.annotationState?.verification?.evidence).toEqual([{ reason: "persisted" }]);

    await sending!;
  });

  it("clears stale state during new-chat and session switching, then replaces persisted state", async () => {
    let resolveSecond: ((value: typeof sessionB) => void) | undefined;
    api.getCopilotSession
      .mockResolvedValueOnce(session)
      .mockImplementationOnce(() => new Promise<typeof sessionB>((resolve) => { resolveSecond = resolve; }));
    const { result, rerender } = renderHook<ReturnType<typeof useCopilotSend>, { id: string | null }>(
      ({ id }: { id: string | null }) => useCopilotSend(id),
      { initialProps: { id: "copilot-1" } },
    );
    await waitFor(() => expect(result.current.session?.id).toBe("copilot-1"));

    rerender({ id: "copilot-2" });
    expect(result.current.session).toBeNull();
    expect(result.current.annotationState).toBeNull();
    expect(result.current.liveEvents).toEqual([]);
    expect(result.current.streamLog).toEqual([]);

    act(() => { resolveSecond?.(sessionB); });
    await waitFor(() => expect(result.current.annotationState?.mission?.goal).toBe("第二个会话"));
    act(() => result.current.replaceSession(session));
    expect(result.current.annotationState?.verification?.evidence).toEqual([{ reason: "persisted" }]);

    rerender({ id: null });
    expect(result.current.session).toBeNull();
    expect(result.current.annotationState).toBeNull();
    expect(result.current.liveEvents).toEqual([]);
    expect(result.current.streamLog).toEqual([]);
  });

  it("passes stream context and refreshes after the stream completes", async () => {
    let done: (() => void) | undefined;
    api.streamCopilotMessage.mockImplementation(
      (_id: string, _text: string, _context: unknown, _onEvent: unknown, onDone: typeof done) => {
        done = onDone;
        return vi.fn();
      },
    );
    const { result } = renderHook(() => useCopilotSend("copilot-1"));
    await waitFor(() => expect(api.getCopilotSession).toHaveBeenCalledTimes(1));
    let sending: Promise<string | null>;
    act(() => {
      sending = result.current.send("继续标注", { context: { dataset_id: "dataset-1" } });
    });
    await waitFor(() => expect(done).toBeDefined());
    act(() => done?.());
    await sending!;

    expect(api.streamCopilotMessage).toHaveBeenCalledWith(
      "copilot-1",
      "继续标注",
      { dataset_id: "dataset-1" },
      expect.any(Function),
      expect.any(Function),
      expect.any(Function),
    );
    expect(api.getCopilotSession).toHaveBeenCalledTimes(2);
  });
});
