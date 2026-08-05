import { useEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { ApprovalCard } from "@/components/copilot/ApprovalCard";
import { AnnotationActionCard } from "@/components/copilot/AnnotationActionCard";
import { AnnotationMissionCard } from "@/components/copilot/AnnotationMissionCard";
import { AnnotationScopeBadge } from "@/components/copilot/AnnotationScopeBadge";
import { ClarificationCard } from "@/components/copilot/ClarificationCard";
import { PlanCard } from "@/components/copilot/PlanCard";
import { ReadinessChecklistCard } from "@/components/copilot/ReadinessChecklistCard";
import { VerificationEvidenceCard } from "@/components/copilot/VerificationEvidenceCard";
import type { CopilotAnnotationState, CopilotMessageItem, CopilotSessionDetail, CopilotSseEvent } from "@/types/api";
import { isAgentUserRole } from "./agentChatUtils";
import { AgentAssistantMessage } from "./AgentAssistantMessage";
import { ScrollAreaFill } from "@/components/ui/scroll-area";
import { AgentUserBubble } from "./AgentUserBubble";

function messageText(content: CopilotMessageItem["content"]): string {
  if (typeof content.text === "string" && content.text.trim()) return content.text;
  return JSON.stringify(content, null, 2);
}

function messageReasoning(content: CopilotMessageItem["content"]): string | null {
  const r = content.reasoning;
  return typeof r === "string" && r.trim() ? r : null;
}

export function AgentChatMessages({
  session,
  streamLog,
  busy,
  error,
  onApprove,
  onReject,
  onRespond,
  approveBusy,
  emptyHint,
  annotationState,
  liveEvents,
}: {
  session: CopilotSessionDetail | null;
  streamLog: string[];
  busy: boolean;
  error?: string;
  onApprove: (input: { editedArguments?: Record<string, unknown>; comment?: string }) => void;
  onReject: (comment?: string) => void;
  onRespond?: (response: string) => void;
  approveBusy?: boolean;
  emptyHint?: string;
  annotationState?: CopilotAnnotationState | null;
  liveEvents?: CopilotSseEvent[];
}) {
  const { t } = useTranslation("agent");
  const bottomRef = useRef<HTMLDivElement>(null);
  const pending = session?.pending_action;
  const structured = annotationState ?? session?.annotation_state ?? null;
  const messages = useMemo(() => session?.messages ?? [], [session?.messages]);
  const lastAssistantId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i]?.role !== "user") return messages[i]?.id;
    }
    return null;
  }, [messages]);

  const liveReasoning = streamLog.length > 0 ? streamLog.join("\n") : null;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [session?.messages, streamLog, busy, pending, liveEvents]);

  return (
    <ScrollAreaFill className="absolute inset-0 [scrollbar-gutter:stable]">
      <div className="mx-auto flex min-h-full min-w-0 max-w-3xl flex-col pb-28">
        <div className="flex min-w-0 max-w-full flex-col gap-5 overflow-x-hidden px-4 py-8 md:px-6">
          {!messages.length && !busy && (
            <p className="text-center text-sm text-muted-foreground">
              {emptyHint ?? t("emptyHint")}
            </p>
          )}

          {messages.map((m) => {
            const text = messageText(m.content);
            if (isAgentUserRole(m.role)) {
              return <AgentUserBubble key={m.id} text={text} />;
            }

            if (m.role === "system" || m.role === "tool") {
              return null;
            }

            const reasoning =
              messageReasoning(m.content) ??
              (m.id === lastAssistantId && liveReasoning ? liveReasoning : null);

            return (
              <AgentAssistantMessage
                key={m.id}
                text={text}
                reasoning={reasoning}
                defaultReasoningOpen={m.id === lastAssistantId && Boolean(liveReasoning)}
              />
            );
          })}

          {busy && liveReasoning && messages.at(-1)?.role === "user" && (
            <AgentAssistantMessage text="" reasoning={liveReasoning} defaultReasoningOpen />
          )}

          {busy && (
            <div className="flex items-center gap-2 py-1.5 text-sm text-muted-foreground">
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
                className="hidden h-6 w-6 items-center justify-center rounded-full bg-muted text-primary animate-bounce"
                style={{ animationDuration: "1.5s" }}
              >
                <i className="far fa-sparkles text-xs" aria-hidden />
              </span>
              <span>{t("sniffingBoundingBoxes")}</span>
            </div>
          )}

          {structured?.scope && <AnnotationScopeBadge scope={structured.scope} />}
          {structured?.mission && <AnnotationMissionCard mission={structured.mission} />}
          {structured?.readiness && <ReadinessChecklistCard checks={structured.readiness} />}
          {structured?.latest_action && <AnnotationActionCard action={structured.latest_action} />}
          {pending && (
            pending.review_kind === "clarification"
              ? <ClarificationCard action={pending} busy={approveBusy} onRespond={onRespond ?? (() => undefined)} />
              : <ApprovalCard action={pending} busy={approveBusy} onApprove={onApprove} onReject={onReject} />
          )}
          {structured?.verification && <VerificationEvidenceCard verification={structured.verification} />}

          {session?.pipeline_config && Object.keys(session.pipeline_config).length > 0 && (
            <PlanCard pipelineConfig={session.pipeline_config} />
          )}

          {session?.job_id && (
            <div className="rounded-lg bg-background p-4 text-sm shadow-none">
              <div className="font-medium text-foreground">关联训练任务</div>
              <code className="mt-1 block break-all text-xs text-muted-foreground">{session.job_id}</code>
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-200">
              {error}
            </div>
          )}

          <div ref={bottomRef} />
        </div>
      </div>
    </ScrollAreaFill>
  );
}

/** 模板 AI 等嵌入式对话的简单消息行 */
export function AgentSimpleChatMessages({
  messages,
  busy,
}: {
  messages: { id: string; role: "user" | "assistant"; text: string; reasoning?: string }[];
  busy?: boolean;
}) {
  const { t } = useTranslation("agent");
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, busy]);

  return (
    <ScrollAreaFill className="absolute inset-0 [scrollbar-gutter:stable]">
      <div className="mx-auto flex min-h-full min-w-0 max-w-3xl flex-col pb-28">
        <div className="flex min-w-0 max-w-full flex-col gap-5 overflow-x-hidden px-4 py-8 md:px-6">
          {!messages.length && !busy && (
            <p className="text-center text-sm text-muted-foreground">
              {t("templateEmptyHint")}
            </p>
          )}
          {messages.map((m) =>
            m.role === "user" ? (
              <AgentUserBubble key={m.id} text={m.text} />
            ) : (
              <AgentAssistantMessage key={m.id} text={m.text} reasoning={m.reasoning} />
            ),
          )}
          {busy && (
            <div className="flex items-center gap-2 py-1.5 text-sm text-muted-foreground">
              <i className="far fa-sparkles animate-pulse text-primary" aria-hidden />
              <span>{t("generatingTemplate")}</span>
            </div>
          )}
          <div ref={bottomRef} />
        </div>
      </div>
    </ScrollAreaFill>
  );
}
