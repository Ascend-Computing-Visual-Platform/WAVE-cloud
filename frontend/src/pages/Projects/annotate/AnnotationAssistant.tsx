import { useEffect, useMemo, useState } from "react";
import { ApprovalCard } from "@/components/copilot/ApprovalCard";
import { Button } from "@/components/ui/button";
import { useAnnotationCopilot, type AnnotationCopilotInput } from "@/hooks/useAnnotationCopilot";

export type AnnotationAssistantProps = AnnotationCopilotInput & {
  onSessionReady?: (sessionId: string) => void;
};

function latestAssistantReply(messages: { role: string; content: { text?: string } }[]): string | null {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message?.role === "assistant" && message.content.text?.trim()) return message.content.text;
  }
  return null;
}

export function AnnotationAssistant(props: AnnotationAssistantProps) {
  const [input, setInput] = useState("");
  const { onSessionReady } = props;
  const copilot = useAnnotationCopilot(props);
  const reply = useMemo(
    () => latestAssistantReply(copilot.session?.messages ?? []),
    [copilot.session?.messages],
  );
  const mission = copilot.annotationState?.mission?.goal ?? copilot.session?.annotation_state?.mission?.goal;
  const pending = copilot.session?.pending_action;
  const canFitApproval = typeof window !== "undefined" && window.innerWidth >= 1280;
  const suppliedSessionId = props.sessionId?.trim() || null;
  const waitingForSuppliedSession = Boolean(suppliedSessionId && !copilot.session);
  const composerDisabled = copilot.busy || copilot.loadingSession || waitingForSuppliedSession;

  useEffect(() => {
    if (copilot.session?.id) onSessionReady?.(copilot.session.id);
  }, [copilot.session?.id, onSessionReady]);

  async function submit() {
    const message = input.trim();
    if (!message || composerDisabled) return;
    const sessionId = await copilot.sendAnnotationMessage(message);
    if (sessionId) setInput("");
  }

  return (
    <aside aria-label="标注助手" className="border-t border-border bg-[var(--surface-container-low)] p-3 lg:w-80 lg:border-l lg:border-t-0">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-foreground">标注助手</h2>
        <a className="text-xs font-medium text-primary hover:underline" href={copilot.openFullSessionHref}>在完整会话中打开</a>
      </div>
      {mission ? <p className="mt-2 truncate text-xs text-muted-foreground">任务：{mission}</p> : null}
      {props.hasUnsavedChanges ? <p className="mt-2 rounded bg-amber-100 px-2 py-1 text-xs text-amber-900 dark:bg-amber-950/50 dark:text-amber-200">当前图片有未保存的标注修改</p> : null}
      {reply ? <p className="mt-3 rounded bg-background p-2 text-sm text-foreground">{reply}</p> : null}
      {copilot.loadingSession ? <p role="status" className="mt-2 text-xs text-muted-foreground">正在加载会话，请稍候</p> : null}
      {copilot.error ? <p role="alert" className="mt-2 text-xs text-destructive">{copilot.error}</p> : null}
      {waitingForSuppliedSession && copilot.error ? (
        <Button type="button" size="sm" className="mt-2" disabled={copilot.loadingSession} onClick={() => { void copilot.retrySessionLoad(); }}>重试加载</Button>
      ) : null}

      {pending ? (
        canFitApproval ? (
          <div className="mt-3">
            <ApprovalCard
              action={pending}
              busy={copilot.approvalBusy}
              onApprove={(value) => { void copilot.approvePendingAction(value); }}
              onReject={(comment) => { void copilot.rejectPendingAction(comment); }}
            />
          </div>
        ) : (
          <p className="mt-3 text-xs text-muted-foreground">
            此审批请在完整会话中处理。<a className="font-medium text-primary hover:underline" href={copilot.openFullSessionHref}>在完整会话中打开</a>
          </p>
        )
      ) : null}

      <div className="mt-3 flex gap-2">
        <textarea
          aria-label="向标注助手提问"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              void submit();
            }
          }}
          disabled={composerDisabled}
          className="min-h-16 flex-1 resize-none rounded border border-input bg-background px-2 py-1.5 text-sm"
        />
        <Button type="button" size="sm" disabled={composerDisabled || !input.trim()} onClick={() => { void submit(); }}>发送</Button>
      </div>
    </aside>
  );
}
