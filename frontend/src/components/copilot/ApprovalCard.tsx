import type { CopilotPendingAction } from "@/types/api";
import { Button } from "@/components/ui/button";
import { ScrollAreaFill } from "@/components/ui/scroll-area";

type Props = {
  action: CopilotPendingAction;
  busy?: boolean;
  onApprove: () => void;
  onReject: () => void;
};

export function ApprovalCard({ action, busy, onApprove, onReject }: Props) {
  return (
    <div className="rounded-[var(--radius-lg)] bg-[var(--surface-container)] p-4">
      <div className="flex items-center gap-2">
        <i className="fa-solid fa-circle-exclamation shrink-0 text-base text-amber-600 dark:text-amber-400" aria-hidden />
        <span className="text-sm font-medium text-foreground">需要您的批准</span>
      </div>
      <p className="mt-2 text-sm text-foreground">{action.summary}</p>
      <div className="mt-2 text-xs text-muted-foreground">
        工具：<code className="rounded bg-[var(--surface-container-high)] px-1 py-0.5 text-foreground">{action.tool_name}</code>
        <span className="mx-1.5">·</span>
        风险：<span className="text-amber-600 dark:text-amber-400">
          Tier {action.risk_tier} · {action.risk}
        </span>
        {action.request_source && (
          <>
            <span className="mx-1.5">·</span>
            来源：{action.request_source === "builtin" ? "WAVE 内置 Agent" : action.request_source}
          </>
        )}
      </div>
      <ScrollAreaFill className="mt-2 max-h-32 rounded bg-[var(--surface-container-high)]">
        <pre className="p-2 text-xs text-muted-foreground">
          {JSON.stringify(action.arguments, null, 2)}
        </pre>
      </ScrollAreaFill>
      <div className="mt-4 flex gap-2">
        <Button type="button" size="sm" disabled={busy} onClick={onApprove}>
          批准执行
        </Button>
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={onReject}>
          拒绝
        </Button>
      </div>
    </div>
  );
}
