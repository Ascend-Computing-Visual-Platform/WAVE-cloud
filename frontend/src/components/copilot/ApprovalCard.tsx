import type { CopilotPendingAction } from "@/types/api";

type Props = {
  action: CopilotPendingAction;
  busy?: boolean;
  onApprove: () => void;
  onReject: () => void;
};

export function ApprovalCard({ action, busy, onApprove, onReject }: Props) {
  return (
    <div className="rounded-lg p-4">
      <div className="text-sm font-medium text-amber-900">需要您的批准</div>
      <p className="mt-2 text-sm text-foreground">{action.summary}</p>
      <div className="mt-2 text-xs text-muted-foreground">
        工具：<code className="text-foreground">{action.tool_name}</code> · 风险：
        <span className="text-amber-700"> {action.risk}</span>
      </div>
      <pre className="mt-2 max-h-32 overflow-auto rounded border border-border bg-background p-2 text-xs text-muted-foreground">
        {JSON.stringify(action.arguments, null, 2)}
      </pre>
      <div className="mt-4 flex gap-2">
        <button
          type="button"
          disabled={busy}
          className="btn2 small primary relative disabled:opacity-50"
          onClick={onApprove}
        >
          批准执行
        </button>
        <button
          type="button"
          disabled={busy}
          className="btn2 small secondary relative disabled:opacity-50"
          onClick={onReject}
        >
          拒绝
        </button>
      </div>
    </div>
  );
}
