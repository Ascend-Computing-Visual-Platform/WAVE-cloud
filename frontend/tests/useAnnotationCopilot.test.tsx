import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  createCopilotSession: vi.fn(),
  getCopilotSession: vi.fn(),
  sendCopilotMessage: vi.fn(),
  streamCopilotMessage: vi.fn(),
}));

vi.mock("@/api/copilot", () => api);

import { useAnnotationCopilot } from "@/hooks/useAnnotationCopilot";

const session = {
  id: "session-existing",
  status: "active",
  graph_thread_id: "thread-existing",
  pipeline_config: {},
  messages: [{ id: "assistant-1", role: "assistant", content: { text: "已准备好继续标注。" } }],
  annotation_state: { mission: { goal: "审核本批图片" } },
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("useAnnotationCopilot", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getCopilotSession.mockResolvedValue(session);
    api.createCopilotSession.mockResolvedValue({ ...session, id: "session-new" });
    api.sendCopilotMessage.mockResolvedValue({ status: "completed" });
    api.streamCopilotMessage.mockImplementation(
      (_id: string, _text: string, _context: unknown, _event: unknown, done: () => void) => {
        queueMicrotask(done);
        return vi.fn();
      },
    );
  });

  it("continues the supplied session without creating another one", async () => {
    const { result } = renderHook(() => useAnnotationCopilot({
      sessionId: "session-existing",
      workspaceSlug: "workspace-a",
      projectSlug: "project-a",
      datasetId: "dataset-a",
      batchId: "batch-a",
      imageId: "image-a",
      hasUnsavedChanges: false,
      currentRoute: "/projects/project-a/annotate?session=session-existing",
    }));

    await waitFor(() => expect(result.current.session?.id).toBe("session-existing"));
    await act(async () => { await result.current.sendAnnotationMessage("继续"); });

    expect(api.createCopilotSession).not.toHaveBeenCalled();
    expect(api.streamCopilotMessage).toHaveBeenCalledWith(
      "session-existing",
      "继续",
      expect.objectContaining({ project_slug: "project-a", image_id: "image-a" }),
      expect.any(Function),
      expect.any(Function),
      expect.any(Function),
    );
    expect(result.current.openFullSessionHref).toBe("/copilot?session=session-existing");
  });

  it("builds a fresh route and dirty context for each annotation turn", async () => {
    const { result, rerender } = renderHook(
      (input) => useAnnotationCopilot(input),
      {
        initialProps: {
          sessionId: "session-existing",
          workspaceSlug: "workspace-a",
          projectSlug: "project-a",
          datasetId: "dataset-a",
          batchId: "batch-a",
          imageId: "image-a",
          hasUnsavedChanges: false,
          currentRoute: "/projects/project-a/annotate?batch=batch-a&session=session-existing",
        },
      },
    );
    await waitFor(() => expect(result.current.session?.id).toBe("session-existing"));

    await act(async () => { await result.current.sendAnnotationMessage("第一张"); });
    rerender({
      sessionId: "session-existing",
      workspaceSlug: "workspace-b",
      projectSlug: "project-a",
      datasetId: "dataset-b",
      batchId: "batch-b",
      imageId: "image-b",
      hasUnsavedChanges: true,
      currentRoute: "/projects/project-a/annotate?batch=batch-b&session=session-existing",
    });
    await act(async () => { await result.current.sendAnnotationMessage("第二张"); });

    expect(api.streamCopilotMessage.mock.calls[0]?.[2]).toEqual({
      workspace_slug: "workspace-a",
      project_slug: "project-a",
      dataset_id: "dataset-a",
      batch_id: "batch-a",
      image_id: "image-a",
      current_route: "/projects/project-a/annotate?batch=batch-a&session=session-existing",
      has_unsaved_changes: false,
    });
    expect(api.streamCopilotMessage.mock.calls[1]?.[2]).toEqual({
      workspace_slug: "workspace-b",
      project_slug: "project-a",
      dataset_id: "dataset-b",
      batch_id: "batch-b",
      image_id: "image-b",
      current_route: "/projects/project-a/annotate?batch=batch-b&session=session-existing",
      has_unsaved_changes: true,
    });
  });

  it("keeps a supplied session non-sendable while its initial load is pending", async () => {
    const initialLoad = deferred<typeof session>();
    api.getCopilotSession.mockReturnValueOnce(initialLoad.promise);
    const { result } = renderHook(() => useAnnotationCopilot({
      sessionId: "session-existing",
      projectSlug: "project-a",
      hasUnsavedChanges: false,
      currentRoute: "/projects/project-a/annotate?session=session-existing",
    }));

    expect(result.current.loadingSession).toBe(true);
    await act(async () => {
      expect(await result.current.sendAnnotationMessage("不要丢失")).toBeNull();
    });

    expect(api.createCopilotSession).not.toHaveBeenCalled();
    expect(api.streamCopilotMessage).not.toHaveBeenCalled();
    act(() => initialLoad.resolve(session));
    await waitFor(() => expect(result.current.loadingSession).toBe(false));
  });

  it("normalizes a blank supplied session so the first turn creates a usable session", async () => {
    const { result } = renderHook(() => useAnnotationCopilot({
      sessionId: "   ",
      projectSlug: "project-a",
      hasUnsavedChanges: false,
      currentRoute: "/projects/project-a/annotate?session=",
    }));

    expect(result.current.loadingSession).toBe(false);
    await act(async () => { await result.current.sendAnnotationMessage("开始标注"); });

    expect(api.createCopilotSession).toHaveBeenCalledOnce();
    expect(result.current.openFullSessionHref).toBe("/copilot?session=session-new");
  });

  it("retries only the failed supplied session before streaming its preserved turn", async () => {
    const retryLoad = deferred<typeof session>();
    api.getCopilotSession
      .mockRejectedValueOnce(new Error("load failed"))
      .mockReturnValueOnce(retryLoad.promise);
    const { result } = renderHook(() => useAnnotationCopilot({
      sessionId: "session-existing",
      projectSlug: "project-a",
      hasUnsavedChanges: false,
      currentRoute: "/projects/project-a/annotate?session=session-existing",
    }));

    await waitFor(() => expect(result.current.error).toBe("load failed"));
    let retrying: Promise<unknown>;
    act(() => { retrying = result.current.retrySessionLoad(); });
    expect(result.current.loadingSession).toBe(true);
    expect(api.createCopilotSession).not.toHaveBeenCalled();

    act(() => retryLoad.resolve(session));
    await retrying!;
    await waitFor(() => expect(result.current.session?.id).toBe("session-existing"));
    await act(async () => { await result.current.sendAnnotationMessage("保留的消息"); });

    expect(api.getCopilotSession).toHaveBeenNthCalledWith(1, "session-existing");
    expect(api.getCopilotSession).toHaveBeenNthCalledWith(2, "session-existing");
    expect(api.streamCopilotMessage).toHaveBeenCalledWith(
      "session-existing",
      "保留的消息",
      expect.any(Object),
      expect.any(Function),
      expect.any(Function),
      expect.any(Function),
    );
    expect(api.createCopilotSession).not.toHaveBeenCalled();
  });
});
