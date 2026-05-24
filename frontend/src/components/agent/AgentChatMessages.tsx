import { useEffect, useRef } from "react";
import { ApprovalCard } from "@/components/copilot/ApprovalCard";
import { PlanCard } from "@/components/copilot/PlanCard";
import type { CopilotMessageItem, CopilotPendingAction, CopilotSessionDetail } from "@/types/api";

function messageText(content: CopilotMessageItem["content"]): string {
  if (typeof content.text === "string" && content.text.trim()) return content.text;
  return JSON.stringify(content, null, 2);
}

export function AgentChatMessages({
  session,
  streamLog,
  busy,
  error,
  onApprove,
  onReject,
  approveBusy,
}: {
  session: CopilotSessionDetail | null;
  streamLog: string[];
  busy: boolean;
  error?: string;
  onApprove: () => void;
  onReject: () => void;
  approveBusy?: boolean;
}) {
  const bottomRef = useRef<HTMLDivElement>(null);
  const pending = session?.pending_action;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [session?.messages, streamLog, busy, pending]);

  return (
    <div className="absolute inset-0 overflow-y-auto [scrollbar-gutter:stable]">
      <div className="mx-auto flex min-h-full min-w-0 max-w-3xl flex-col pb-28">
        <div className="flex min-w-0 max-w-full flex-col gap-5 overflow-x-hidden px-4 py-8 md:px-6">
          {!session?.messages.length && !busy && (
            <p className="text-center text-sm text-muted-foreground">
              描述你的视觉 AI 目标，Agent 将协助选择任务类型、数据集与训练流程。
            </p>
          )}

          {session?.messages.map((m) =>
            m.role === "user" ? (
              <div key={m.id} className="group/message flex w-full min-w-0 max-w-full justify-end">
                <div className="flex min-w-0 max-w-[85%] flex-col items-end gap-1">
                  <div className="max-w-full whitespace-pre-wrap rounded-lg border border-gray-300 bg-gray-100 px-4 py-3 text-base text-gray-900 [overflow-wrap:anywhere] dark:border-border dark:bg-muted dark:text-foreground">
                    {messageText(m.content)}
                  </div>
                </div>
              </div>
            ) : (
              <div key={m.id} className="group/message flex w-full min-w-0 max-w-full justify-start">
                <div className="flex min-w-0 max-w-[85%] flex-col gap-1">
                  <div className="max-w-full whitespace-pre-wrap rounded-lg border border-border bg-background px-4 py-3 text-base text-foreground shadow-none [overflow-wrap:anywhere]">
                    {messageText(m.content)}
                  </div>
                </div>
              </div>
            ),
          )}

          {streamLog.map((line, i) => (
            <div key={`stream-${i}`} className="text-sm text-muted-foreground">
              {line}
            </div>
          ))}

          {busy && (
            <div className="flex items-center gap-2 py-1.5 text-sm text-gray-500 dark:text-muted-foreground">
              <img
                src="/images/lenny-talking.png"
                alt=""
                className="h-6 w-6 animate-bounce"
                style={{ imageRendering: "pixelated", animationDuration: "1.5s" }}
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                  const fallback = e.currentTarget.nextElementSibling;
                  if (fallback instanceof HTMLElement) fallback.style.display = "flex";
                }}
              />
              <span
                className="hidden h-6 w-6 items-center justify-center rounded-full bg-gray-100 text-purple-600 animate-bounce dark:bg-muted dark:text-primary"
                style={{ animationDuration: "1.5s" }}
              >
                <i className="far fa-sparkles text-xs" aria-hidden />
              </span>
              <span>Sniffing out bounding boxes</span>
            </div>
          )}

          {pending && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-1">
              <ApprovalCard
                action={pending as CopilotPendingAction}
                busy={approveBusy}
                onApprove={onApprove}
                onReject={onReject}
              />
            </div>
          )}

          {session?.pipeline_config && Object.keys(session.pipeline_config).length > 0 && (
            <div className="rounded-lg border border-border bg-muted/50 p-3">
              <PlanCard pipelineConfig={session.pipeline_config} />
            </div>
          )}

          {session?.job_id && (
            <div className="rounded-lg border border-border bg-background p-4 text-sm shadow-none">
              <div className="font-medium text-foreground">关联训练任务</div>
              <code className="mt-1 block break-all text-xs text-muted-foreground">{session.job_id}</code>
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {error}
            </div>
          )}

          <div ref={bottomRef} />
        </div>
      </div>
    </div>
  );
}
