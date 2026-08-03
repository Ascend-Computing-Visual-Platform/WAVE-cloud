import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApprovalCard } from "@/components/copilot/ApprovalCard";

const action = {
  id: "action-1",
  tool_name: "annotation:update_annotation_template",
  arguments: { project_id: "project-1", labels: ["helmet"] },
  risk: "medium",
  summary: "更新标注模板",
  decision: "pending",
  preview: { before: { labels: ["person"] }, after: { labels: ["helmet"] } },
};

describe("ApprovalCard", () => {
  afterEach(cleanup);

  it("shows before and after values and submits a valid edited JSON object", () => {
    const onApprove = vi.fn();
    render(<ApprovalCard action={action} onApprove={onApprove} onReject={vi.fn()} />);

    expect(screen.getByText(/^变更前/)).toBeInTheDocument();
    expect(screen.getByText(/^变更后/)).toBeInTheDocument();
    const editor = screen.getByLabelText("操作参数 JSON");
    fireEvent.change(editor, { target: { value: '{"project_id":"project-2"}' } });
    fireEvent.click(screen.getByRole("button", { name: "批准执行" }));

    expect(onApprove).toHaveBeenCalledWith({ editedArguments: { project_id: "project-2" } });
  });

  it("includes a non-blank review comment for approval and rejection", () => {
    const onApprove = vi.fn();
    const onReject = vi.fn();
    const { rerender } = render(<ApprovalCard action={action} onApprove={onApprove} onReject={onReject} />);

    fireEvent.change(screen.getByLabelText("审批说明（可选）"), { target: { value: "  已核对  " } });
    fireEvent.click(screen.getByRole("button", { name: "批准执行" }));
    expect(onApprove).toHaveBeenCalledWith({
      editedArguments: action.arguments,
      comment: "已核对",
    });

    rerender(<ApprovalCard action={{ ...action, id: "action-2" }} onApprove={onApprove} onReject={onReject} />);
    fireEvent.change(screen.getByLabelText("审批说明（可选）"), { target: { value: "范围不正确" } });
    fireEvent.click(screen.getByRole("button", { name: "拒绝" }));
    expect(onReject).toHaveBeenCalledWith("范围不正确");
  });

  it("keeps the approval pending and shows an inline error for invalid JSON", () => {
    const onApprove = vi.fn();
    render(<ApprovalCard action={action} onApprove={onApprove} onReject={vi.fn()} />);

    fireEvent.change(screen.getByLabelText("操作参数 JSON"), { target: { value: "[]" } });
    fireEvent.click(screen.getByRole("button", { name: "批准执行" }));

    expect(onApprove).not.toHaveBeenCalled();
    expect(screen.getByText("请输入 JSON 对象，不能是数组。")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "批准执行" })).toBeEnabled();
  });
});
