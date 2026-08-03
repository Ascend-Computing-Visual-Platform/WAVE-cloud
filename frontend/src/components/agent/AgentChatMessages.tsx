import { useEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { ApprovalCard } from "@/components/copilot/ApprovalCard";
import {
  AskHumanCard,
  type HumanChoiceOption,
} from "@/components/copilot/AskHumanCard";
import { PlanCard } from "@/components/copilot/PlanCard";
import type { CopilotMessageItem, CopilotSessionDetail } from "@/types/api";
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

function messageInteraction(
  content: CopilotMessageItem["content"],
): {
  question: string;
  options: Array<string | HumanChoiceOption>;
} | null {
  const interaction = content.interaction;
  if (
    !interaction ||
    typeof interaction !== "object" ||
    (interaction as { type?: unknown }).type !== "choice"
  ) {
    return null;
  }
  const question = (interaction as { question?: unknown }).question;
  const options = (interaction as { options?: unknown }).options;
  if (typeof question !== "string" || !Array.isArray(options)) return null;
  return {
    question,
    options: options.filter(
      (option): option is string | HumanChoiceOption =>
        typeof option === "string" ||
        (Boolean(option) &&
          typeof option === "object" &&
          typeof (option as HumanChoiceOption).label === "string"),
    ),
  };
}

function AgentTurnMeta({
  content,
}: {
  content: CopilotMessageItem["content"];
}) {
  const skill =
    typeof content.skill === "string" && content.skill ? content.skill : null;
  const tools = Array.isArray(content.tools) ? content.tools : [];
  const resources = Array.isArray(content.resources) ? content.resources : [];
  const degradedReason =
    content.degraded_mode && typeof content.degraded_reason === "string"
      ? content.degraded_reason
      : null;
  if (!skill && !tools.length && !resources.length && !degradedReason) {
    return null;
  }
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
      {skill && (
        <span className="rounded-full bg-primary/10 px-2 py-1 text-primary">
          Skill · {skill}
        </span>
      )}
      {tools.map((tool) => (
        <span
          key={`${tool.name}-${tool.status}`}
          className="rounded-full bg-[var(--surface-container-high)] px-2 py-1"
        >
          工具 · {tool.name} · {tool.status}
        </span>
      ))}
      {degradedReason && (
        <span className="w-full rounded-md bg-amber-50 px-2 py-1.5 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          降级模式：{degradedReason}
        </span>
      )}
      {resources.map((resource) => (
        <a
          key={`${resource.kind}-${resource.id}`}
          href={resource.url}
          className="rounded-full bg-[var(--surface-container-high)] px-2 py-1 text-primary hover:underline"
        >
          {resource.label}
          <i className="far fa-arrow-up-right-from-square ml-1" aria-hidden />
        </a>
      ))}
    </div>
  );
}

export function AgentChatMessages({
  session,
  streamLog,
  streamText,
  busy,
  error,
  onApprove,
  onReject,
  onAnswer,
  approveBusy,
  emptyHint,
  oneTimeSecret,
  onDismissSecret,
}: {
  session: CopilotSessionDetail | null;
  streamLog: string[];
  streamText: string;
  busy: boolean;
  error?: string;
  onApprove: () => void;
  onReject: () => void;
  onAnswer?: (answer: string) => void;
  approveBusy?: boolean;
  emptyHint?: string;
  oneTimeSecret?: string | null;
  onDismissSecret?: () => void;
}) {
  const { t } = useTranslation("agent");
  const bottomRef = useRef<HTMLDivElement>(null);
  const pending = session?.pending_action;
  const messages = useMemo(() => session?.messages ?? [], [session?.messages]);
  const lastAssistantId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i]?.role !== "user") return messages[i]?.id;
    }
    return null;
  }, [messages]);

  const liveReasoning = streamLog.length > 0 ? streamLog.join("\n") : null;
  const liveText = streamText || null;

  useEffect(() => {
    bottomRef.current?.scrollIntoView?.({ behavior: "smooth" });
  }, [session?.messages, streamLog, busy, pending]);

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
            const interaction =
              m.id === lastAssistantId && !pending
                ? messageInteraction(m.content)
                : null;

            return (
              <div key={m.id}>
                <AgentAssistantMessage
                  text={text}
                  reasoning={reasoning}
                  defaultReasoningOpen={m.id === lastAssistantId && Boolean(liveReasoning)}
                />
                <AgentTurnMeta content={m.content} />
                {interaction ? (
                  <div className="mt-3">
                    <AskHumanCard
                      question={interaction.question}
                      options={interaction.options}
                      busy={busy || approveBusy}
                      onAnswer={(answer) => onAnswer?.(answer)}
                    />
                  </div>
                ) : null}
              </div>
            );
          })}

          {busy && liveText && messages.at(-1)?.role === "user" && (
            <AgentAssistantMessage text={liveText} reasoning={liveReasoning} defaultReasoningOpen />
          )}

          {busy && !liveText && (
            <div className="flex items-center gap-2 py-1.5 text-sm text-muted-foreground">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-muted text-primary animate-bounce"
                style={{ animationDuration: "1.5s" }}>
                <i className="fas fa-wand-magic text-xs" aria-hidden />
              </span>
              <span>{t("sniffingBoundingBoxes")}</span>
            </div>
          )}

          {pending && pending.tool_name === "ask_human" && (
            <AskHumanCard
              question={(pending.arguments?.question as string) || pending.summary || ""}
              options={
                (pending.arguments?.options as Array<string | HumanChoiceOption>) || []
              }
              busy={approveBusy}
              onAnswer={(answer) => onAnswer?.(answer)}
            />
          )}

          {pending && pending.tool_name !== "ask_human" && (
            <ApprovalCard
              action={pending}
              busy={approveBusy}
              onApprove={onApprove}
              onReject={onReject}
            />
          )}

          {oneTimeSecret && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-medium">一次性部署 API Key</p>
                  <p className="mt-1 text-xs">
                    关闭后无法再次查看。请立即复制到安全的密钥管理工具。
                  </p>
                </div>
                {onDismissSecret && (
                  <button
                    type="button"
                    className="text-xs underline"
                    onClick={onDismissSecret}
                  >
                    我已保存
                  </button>
                )}
              </div>
              <div className="mt-3 flex items-center gap-2">
                <code className="min-w-0 flex-1 break-all rounded bg-background px-2 py-1.5 text-xs text-foreground">
                  {oneTimeSecret}
                </code>
                <button
                  type="button"
                  className="rounded bg-amber-900 px-3 py-1.5 text-xs text-white"
                  onClick={() => {
                    void navigator.clipboard.writeText(oneTimeSecret);
                  }}
                >
                  复制
                </button>
              </div>
            </div>
          )}

          {session?.pipeline_config && Object.keys(session.pipeline_config).length > 0 && (
            <PlanCard pipelineConfig={session.pipeline_config} />
          )}

          {session?.job_id && (
            <div className="rounded-lg bg-background p-4 text-sm shadow-none">
              <div className="font-medium text-foreground">{t("associatedTrainingJob")}</div>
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
              <i className="fas fa-wand-magic animate-pulse text-primary" aria-hidden />
              <span>{t("generatingTemplate")}</span>
            </div>
          )}
          <div ref={bottomRef} />
        </div>
      </div>
    </ScrollAreaFill>
  );
}
