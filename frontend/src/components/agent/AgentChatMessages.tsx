import { useEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { ApprovalCard } from "@/components/copilot/ApprovalCard";
import {
  AskHumanCard,
  type HumanChoiceOption,
} from "@/components/copilot/AskHumanCard";
import type { CopilotMessageItem, CopilotSessionDetail } from "@/types/api";
import type { AgentStreamEvent } from "@/hooks/useCopilotSend";
import { isAgentUserRole } from "./agentChatUtils";
import { AgentAssistantMessage } from "./AgentAssistantMessage";
import { AgentActivityTimeline } from "./AgentActivityTimeline";
import { ScrollAreaFill } from "@/components/ui/scroll-area";
import { EmptyStateHero } from "@/components/ui/empty-state";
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

function AgentTurnMeta({ content }: { content: CopilotMessageItem["content"] }) {
  const skill =
    typeof content.skill === "string" && content.skill ? content.skill : null;
  const tools = Array.isArray(content.tools) ? content.tools : [];
  const resources = Array.isArray(content.resources) ? content.resources : [];
  const degradedReason =
    content.degraded_mode && typeof content.degraded_reason === "string"
      ? content.degraded_reason
      : null;
  return (
    <AgentActivityTimeline
      skill={skill}
      tools={tools}
      resources={resources}
      degradedReason={degradedReason}
    />
  );
}

export function AgentChatMessages({
  session,
  streamLog,
  streamEvents = [],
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
  streamEvents?: AgentStreamEvent[];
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

  const liveReasoning = streamLog.length > 0
    ? streamLog.filter((entry) => !entry.startsWith("已选择 Skill：") && !entry.startsWith("正在调用工具：") && !entry.startsWith("工具完成：") && !entry.startsWith("已生成审批提案：")).join("")
    : null;
  const liveText = streamText || null;

  useEffect(() => {
    bottomRef.current?.scrollIntoView?.({ behavior: "smooth", block: "end" });
  }, [session?.messages, pending]);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      bottomRef.current?.scrollIntoView?.({ block: "end" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [streamEvents, streamText, busy]);

  return (
    <ScrollAreaFill className="absolute inset-0 [scrollbar-gutter:stable]">
      <div className="mx-auto flex min-h-full min-w-0 max-w-3xl flex-col pb-32">
        <div className="flex min-w-0 max-w-full flex-col gap-8 overflow-x-hidden px-4 py-8 md:px-7 md:py-10">
          {!messages.length && !busy && (
            <EmptyStateHero
              icon="far fa-comment-dots"
              title={emptyHint ?? t("emptyHint")}
              className="min-h-full"
              titleClassName="text-sm text-foreground"
            />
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
            <div className="motion-safe:animate-in motion-safe:fade-in motion-safe:duration-300">
              <AgentActivityTimeline streamEvents={streamEvents} busy />
              <div className="mt-4">
                <AgentAssistantMessage text={liveText} reasoning={liveReasoning} />
              </div>
            </div>
          )}

          {busy && !liveText && (
            <AgentActivityTimeline streamEvents={streamEvents} busy />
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
            <div className="rounded-[var(--radius-md)] border border-[var(--warning-banner-border)] bg-[var(--warning-banner-bg)] p-4 text-sm text-[var(--warning-banner-fg)]">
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

          {session?.job_id && (
            <div className="rounded-lg bg-background p-4 text-sm shadow-none">
              <div className="font-medium text-foreground">{t("associatedTrainingJob")}</div>
              <code className="mt-1 block break-all text-xs text-muted-foreground">{session.job_id}</code>
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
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
      <div className="mx-auto flex min-h-full min-w-0 max-w-3xl flex-col pb-32">
        <div className="flex min-w-0 max-w-full flex-col gap-8 overflow-x-hidden px-4 py-8 md:px-7 md:py-10">
          {!messages.length && !busy && (
            <EmptyStateHero
              icon="far fa-layer-group"
              title={t("templateEmptyHint")}
              className="min-h-full"
              titleClassName="text-sm text-foreground"
            />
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
