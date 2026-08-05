import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AgentChatMessages } from "@/components/agent/AgentChatMessages";

HTMLElement.prototype.scrollIntoView = vi.fn();

const annotationState = {
  scope: { workspace_slug: "vision", project_slug: "helmet", dataset_id: "dataset-1" },
  mission: {
    goal: "完成安全帽标注",
    current_step: "verification",
    status: "blocked",
    blockers: ["缺少一张图片"],
    progress: { completed_count: 2, image_count: 3 },
    next_recommended_step: "补充图片后重新验证",
  },
  readiness: [{ code: "dataset", passed: false, blocking: true, message: "请选择数据集" }],
  latest_action: { action_type: "update_annotation_template", arguments: { project_id: "project-1" } },
  verification: {
    verified: true,
    expected: { label: "helmet" },
    actual: { label: "helmet" },
    evidence: [{ source: "database", count: 1 }],
  },
};

const session = {
  id: "session-1",
  status: "waiting_approval",
  graph_thread_id: "thread-1",
  pipeline_config: {},
  messages: [{ id: "assistant-1", role: "assistant", content: { text: "已读取范围" } }],
  annotation_state: annotationState,
  pending_action: {
    id: "pending-1",
    tool_name: "annotation:update_annotation_template",
    arguments: { project_id: "project-1" },
    risk: "medium",
    summary: "请确认更新",
    decision: "pending",
  },
};

describe("AgentChatMessages", () => {
  afterEach(cleanup);

  it("renders annotation state in its fixed order while legacy chat stays usable", () => {
    const { container, rerender } = render(
      <AgentChatMessages
        session={session}
        streamLog={[]}
        busy={false}
        onApprove={vi.fn()}
        onReject={vi.fn()}
      />,
    );
    const ids = [
      "annotation-scope",
      "annotation-mission",
      "annotation-readiness",
      "annotation-action",
      "annotation-approval",
      "annotation-verification",
    ];
    const cards = ids.map((id) => container.querySelector(`[data-testid="${id}"]`));
    expect(cards.every((card) => card instanceof HTMLElement)).toBe(true);
    for (let index = 0; index < cards.length - 1; index += 1) {
      expect(cards[index]?.compareDocumentPosition(cards[index + 1] as Node) ?? 0).toBe(4);
    }
    expect(screen.getByText(/缺少一张图片/)).toBeInTheDocument();
    expect(screen.getByText("验证通过")).toBeInTheDocument();

    rerender(
      <AgentChatMessages
        session={{ ...session, pending_action: undefined, annotation_state: undefined }}
        streamLog={[]}
        busy={false}
        onApprove={vi.fn()}
        onReject={vi.fn()}
      />,
    );
    expect(screen.getByText("已读取范围")).toBeInTheDocument();
    expect(container.querySelector("[data-testid='annotation-mission']")).toBeNull();
  });

  it("submits clarification responses without exposing approval controls", () => {
    const onRespond = vi.fn();
    const Messages = AgentChatMessages as React.ComponentType<Record<string, unknown>>;
    render(
      <Messages
        session={{
          ...session,
          pending_action: {
            ...session.pending_action,
            review_kind: "clarification",
            question: "请选择项目",
          },
        }}
        streamLog={[]}
        busy={false}
        onApprove={vi.fn()}
        onReject={vi.fn()}
        onRespond={onRespond}
      />,
    );

    fireEvent.change(screen.getByLabelText("回答"), { target: { value: "helmet" } });
    fireEvent.click(screen.getByRole("button", { name: "提交回答" }));
    expect(onRespond).toHaveBeenCalledWith("helmet");
    expect(screen.queryByRole("button", { name: "批准执行" })).not.toBeInTheDocument();
  });
});
