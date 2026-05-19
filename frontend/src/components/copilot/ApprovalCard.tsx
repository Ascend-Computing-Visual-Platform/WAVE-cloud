import type { CopilotPendingAction } from "@/types/api";

type Props = {
  action: CopilotPendingAction;
  busy?: boolean;
  onApprove: () => void;
  onReject: () => void;
};

export function ApprovalCard({ action, busy, onApprove, onReject }: Props) {
  return (
    <div className="rounded-lg border border-amber-500/40 bg-amber-950/30 p-4">
      <div className="text-sm font-medium text-amber-200">需要您的批准</div>
      <p className="mt-2 text-sm text-zinc-200">{action.summary}</p>
      <div className="mt-2 text-xs text-zinc-400">
        工具：<code className="text-zinc-300">{action.tool_name}</code> · 风险：
        <span className="text-amber-300"> {action.risk}</span>
      </div>
      <pre className="mt-2 max-h-32 overflow-auto rounded bg-black/30 p-2 text-xs text-zinc-400">
        {JSON.stringify(action.arguments, null, 2)}
      </pre>
      <div className="mt-4 flex gap-2">
        <button
          type="button"
          disabled={busy}
          className="rounded-md bg-emerald-600 px-4 py-2 text-sm text-white hover:bg-emerald-500 disabled:opacity-50"
          onClick={onApprove}
        >
          批准执行
        </button>
        <button
          type="button"
          disabled={busy}
          className="rounded-md bg-zinc-700 px-4 py-2 text-sm text-white hover:bg-zinc-600 disabled:opacity-50"
          onClick={onReject}
        >
          拒绝
        </button>
      </div>
    </div>
  );
}
