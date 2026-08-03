import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const copilot = vi.hoisted(() => ({ useAnnotationCopilot: vi.fn() }));
vi.mock("@/hooks/useAnnotationCopilot", () => copilot);

import { AnnotationAssistant } from "@/pages/Projects/annotate/AnnotationAssistant";

const sendAnnotationMessage = vi.fn();

describe("AnnotationAssistant", () => {
  afterEach(() => cleanup());

  beforeEach(() => {
    vi.clearAllMocks();
    sendAnnotationMessage.mockResolvedValue("session-7");
    copilot.useAnnotationCopilot.mockReturnValue({
      session: {
        id: "session-7",
        status: "active",
        graph_thread_id: "thread-7",
        pipeline_config: {},
        messages: [{ id: "assistant-7", role: "assistant", content: { text: "请先确认安全帽边界。" } }],
      },
      sendAnnotationMessage,
      busy: false,
      loadingSession: false,
      error: undefined,
      annotationState: { mission: { goal: "完成当前批次标注" } },
      openFullSessionHref: "/copilot?session=session-7",
    });
  });

  it("renders the latest reply, one-line Mission, dirty warning, composer, and same-session full-chat link", () => {
    render(
      <AnnotationAssistant
        sessionId="session-7"
        workspaceSlug="acme"
        projectSlug="demo"
        datasetId="dataset-1"
        batchId="batch-1"
        imageId="image-1"
        hasUnsavedChanges
        currentRoute="/projects/demo/annotate?batch=batch-1&session=session-7"
      />,
    );

    expect(screen.getByText("请先确认安全帽边界。")).toBeInTheDocument();
    expect(screen.getByText("任务：完成当前批次标注")).toBeInTheDocument();
    expect(screen.getByText("当前图片有未保存的标注修改")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "在完整会话中打开" })).toHaveAttribute(
      "href",
      "/copilot?session=session-7",
    );

    fireEvent.change(screen.getByRole("textbox", { name: "向标注助手提问" }), { target: { value: "检查当前图片" } });
    fireEvent.click(screen.getByRole("button", { name: "发送" }));
    expect(sendAnnotationMessage).toHaveBeenCalledWith("检查当前图片");
  });

  it("guides pending approvals to the same full session when the compact layout cannot safely fit controls", () => {
    copilot.useAnnotationCopilot.mockReturnValue({
      session: {
        id: "session-7",
        status: "waiting_approval",
        graph_thread_id: "thread-7",
        pipeline_config: {},
        messages: [],
        pending_action: {
          id: "action-7",
          tool_name: "apply_annotations",
          arguments: {},
          risk: "medium",
          summary: "应用当前标注",
          decision: "approval_required",
        },
      },
      sendAnnotationMessage,
      busy: false,
      loadingSession: false,
      error: undefined,
      annotationState: null,
      openFullSessionHref: "/copilot?session=session-7",
    });
    render(
      <AnnotationAssistant
        sessionId="session-7"
        projectSlug="demo"
        hasUnsavedChanges={false}
        currentRoute="/projects/demo/annotate?session=session-7"
      />,
    );

    expect(screen.getByText(/此审批请在完整会话中处理/)).toBeInTheDocument();
    for (const link of screen.getAllByRole("link", { name: "在完整会话中打开" })) {
      expect(link).toHaveAttribute("href", "/copilot?session=session-7");
    }
  });

  it("disables a supplied-session composer with an accessible loading status", () => {
    copilot.useAnnotationCopilot.mockReturnValue({
      session: null,
      sendAnnotationMessage,
      busy: false,
      loadingSession: true,
      error: undefined,
      annotationState: null,
      openFullSessionHref: "/copilot?session=session-7",
    });
    render(
      <AnnotationAssistant
        sessionId="session-7"
        projectSlug="demo"
        hasUnsavedChanges={false}
        currentRoute="/projects/demo/annotate?session=session-7"
      />,
    );

    expect(screen.getByRole("status")).toHaveTextContent("正在加载会话");
    expect(screen.getByRole("textbox", { name: "向标注助手提问" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "发送" })).toBeDisabled();
  });

  it("preserves a failed-session message until a send succeeds", async () => {
    sendAnnotationMessage.mockResolvedValueOnce(null);
    copilot.useAnnotationCopilot.mockReturnValue({
      session: null,
      sendAnnotationMessage,
      busy: false,
      loadingSession: false,
      error: "加载会话失败",
      annotationState: null,
      openFullSessionHref: "/copilot?session=session-7",
    });
    render(
      <AnnotationAssistant
        sessionId="session-7"
        projectSlug="demo"
        hasUnsavedChanges={false}
        currentRoute="/projects/demo/annotate?session=session-7"
      />,
    );

    const composer = screen.getByRole("textbox", { name: "向标注助手提问" });
    fireEvent.change(composer, { target: { value: "加载后继续" } });
    fireEvent.click(screen.getByRole("button", { name: "发送" }));

    await screen.findByRole("alert");
    expect(composer).toHaveValue("加载后继续");
  });

  it("offers a disabled-during-retry loader instead of a fake supplied-session send", () => {
    const retrySessionLoad = vi.fn();
    copilot.useAnnotationCopilot.mockReturnValue({
      session: null,
      sendAnnotationMessage,
      retrySessionLoad,
      busy: false,
      loadingSession: false,
      error: "加载会话失败",
      annotationState: null,
      openFullSessionHref: "/copilot?session=session-7",
    });
    render(
      <AnnotationAssistant
        sessionId="session-7"
        projectSlug="demo"
        hasUnsavedChanges={false}
        currentRoute="/projects/demo/annotate?session=session-7"
      />,
    );

    expect(screen.getByRole("textbox", { name: "向标注助手提问" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "重试加载" }));
    expect(retrySessionLoad).toHaveBeenCalledOnce();
  });

  it("notifies the page when the shared session becomes ready", () => {
    const onSessionReady = vi.fn();
    render(
      <AnnotationAssistant
        sessionId={null}
        projectSlug="demo"
        hasUnsavedChanges={false}
        currentRoute="/projects/demo/annotate"
        onSessionReady={onSessionReady}
      />,
    );

    expect(onSessionReady).toHaveBeenCalledWith("session-7");
  });
});
