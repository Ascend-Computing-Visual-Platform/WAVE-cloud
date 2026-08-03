import { useState } from "react";
import type { CopilotPendingAction } from "@/types/api";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

type Props = {
  action: CopilotPendingAction;
  busy?: boolean;
  onApprove: (input: { editedArguments?: Record<string, unknown>; comment?: string }) => void;
  onReject: (comment?: string) => void;
};

export function ApprovalCard({ action, busy, onApprove, onReject }: Props) {
  return <ApprovalEditor key={action.id} action={action} busy={busy} onApprove={onApprove} onReject={onReject} />;
}

function ApprovalEditor({ action, busy, onApprove, onReject }: Props) {
  const [json, setJson] = useState(() => JSON.stringify(action.arguments, null, 2));
  const [comment, setComment] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);

  const approve = () => {
    try {
      const parsed: unknown = JSON.parse(json);
      if (!parsed || Array.isArray(parsed) || typeof parsed !== "object") {
        throw new Error("请输入 JSON 对象，不能是数组。");
      }
      setValidationError(null);
      onApprove({
        editedArguments: parsed as Record<string, unknown>,
        ...(comment.trim() ? { comment: comment.trim() } : {}),
      });
    } catch (error) {
      setValidationError(error instanceof Error && error.message === "请输入 JSON 对象，不能是数组。"
        ? error.message
        : "请输入有效的 JSON 对象。");
    }
  };

  return (
    <section data-testid="annotation-approval" className="rounded-[var(--radius-lg)] border border-amber-300 bg-[var(--surface-container)] p-3 dark:border-amber-900">
      <div className="flex items-center gap-2">
        <i className="fa-solid fa-circle-exclamation shrink-0 text-base text-amber-600 dark:text-amber-400" aria-hidden />
        <span className="text-sm font-medium text-foreground">需要您的批准</span>
      </div>
      <p className="mt-2 text-sm text-foreground">{action.summary}</p>
      <div className="mt-2 text-xs text-muted-foreground">
        工具：<code className="rounded bg-[var(--surface-container-high)] px-1 py-0.5 text-foreground">{action.tool_name}</code>
        <span className="mx-1.5">·</span>
        风险：<span className="text-amber-600 dark:text-amber-400">{action.risk}</span>
      </div>
      {action.preview && (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <pre className="overflow-auto rounded bg-[var(--surface-container-high)] p-2 text-xs text-muted-foreground">变更前{"\n"}{JSON.stringify(action.preview.before ?? {}, null, 2)}</pre>
          <pre className="overflow-auto rounded bg-[var(--surface-container-high)] p-2 text-xs text-muted-foreground">变更后{"\n"}{JSON.stringify(action.preview.after ?? {}, null, 2)}</pre>
        </div>
      )}
      <label className="mt-3 block text-xs font-medium text-foreground" htmlFor={`approval-arguments-${action.id}`}>操作参数 JSON</label>
      <Textarea
        id={`approval-arguments-${action.id}`}
        value={json}
        onChange={(event) => setJson(event.target.value)}
        aria-invalid={Boolean(validationError)}
        className="mt-1 min-h-28 font-mono text-xs"
        disabled={busy}
      />
      {validationError && <p role="alert" className="mt-1 text-xs text-destructive">{validationError}</p>}
      <label className="mt-3 block text-xs font-medium text-foreground" htmlFor={`approval-comment-${action.id}`}>审批说明（可选）</label>
      <input
        id={`approval-comment-${action.id}`}
        value={comment}
        onChange={(event) => setComment(event.target.value)}
        className="mt-1 w-full rounded-sm border border-input bg-background px-3 py-2 text-sm"
        disabled={busy}
      />
      <div className="mt-3 flex gap-2">
        <Button type="button" size="sm" disabled={busy} onClick={approve}>
          批准执行
        </Button>
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => onReject(comment.trim() || undefined)}>
          拒绝
        </Button>
      </div>
    </section>
  );
}
