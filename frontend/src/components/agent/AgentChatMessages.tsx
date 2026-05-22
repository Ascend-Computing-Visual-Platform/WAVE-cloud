import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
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
            <p className="text-center text-sm text-gray-500">
              描述你的视觉 AI 目标，Agent 将协助选择任务类型、数据集与训练流程。
            </p>
          )}

          {session?.messages.map((m) =>
            m.role === "user" ? (
              <div key={m.id} className="group/message flex w-full min-w-0 max-w-full justify-end">
                <div className="flex min-w-0 max-w-[85%] flex-col items-end gap-1">
                  <div className="max-w-full whitespace-pre-wrap rounded-lg border border-gray-300 bg-gray-100 px-4 py-3 text-base text-gray-900 [overflow-wrap:anywhere]">
                    {messageText(m.content)}
                  </div>
                </div>
              </div>
            ) : (
              <div key={m.id} className="group/message flex w-full min-w-0 max-w-full justify-start">
                <div className="flex min-w-0 max-w-[85%] flex-col gap-1">
                  <div className="max-w-full whitespace-pre-wrap rounded-lg border border-gray-200 bg-white px-4 py-3 text-base text-gray-900 shadow-sm [overflow-wrap:anywhere]">
                    {messageText(m.content)}
                  </div>
                </div>
              </div>
            ),
          )}

          {streamLog.map((line, i) => (
            <div key={`stream-${i}`} className="text-sm text-gray-600">
              {line}
            </div>
          ))}

          {busy && (
            <div className="flex items-center gap-2 py-1.5 text-sm text-gray-500">
              <span
                className="flex h-6 w-6 items-center justify-center rounded-full bg-purple-100 text-brand animate-bounce"
                style={{ animationDuration: "1.5s" }}
              >
                <i className="far fa-sparkles text-xs" aria-hidden />
              </span>
              <span>正在分析…</span>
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
            <div className="rounded-lg border border-gray-200 bg-gray-50 p-3">
              <PlanCard pipelineConfig={session.pipeline_config} />
            </div>
          )}

          {session?.job_id && (
            <div className="rounded-lg border border-gray-200 bg-white p-4 text-sm shadow-sm">
              <div className="font-medium text-gray-900">关联训练任务</div>
              <code className="mt-1 block break-all text-xs text-gray-500">{session.job_id}</code>
              <div className="mt-3 flex flex-wrap gap-3">
                <Link
                  className="text-sm text-brand hover:underline"
                  to={`/train/monitor?job=${encodeURIComponent(session.job_id)}`}
                >
                  打开训练监控
                </Link>
                <Link className="text-sm text-brand hover:underline" to="/jobs">
                  任务列表
                </Link>
              </div>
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
