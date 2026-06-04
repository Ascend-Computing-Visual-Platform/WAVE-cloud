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
    <div className="rounded-lg p-4">
      <div className="text-sm font-medium text-amber-900 dark:text-amber-200">需要您的批准</div>
      <p className="mt-2 text-sm text-foreground">{action.summary}</p>
      <div className="mt-2 text-xs text-muted-foreground">
        工具：<code className="text-foreground">{action.tool_name}</code> · 风险：
        <span className="text-amber-700 dark:text-amber-300"> {action.risk}</span>
      </div>
      <ScrollAreaFill className="mt-2 max-h-32 rounded border border-border bg-background">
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
