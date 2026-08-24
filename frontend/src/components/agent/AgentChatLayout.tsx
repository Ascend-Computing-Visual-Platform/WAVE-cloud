import { useMemo, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { CopilotSessionDetail } from "@/types/api";
import { AgentChatComposer } from "./AgentChatComposer";
import { AgentChatHistory } from "./AgentChatHistory";
import { Button } from "@/components/ui/button";
import { AgentChatMessages } from "./AgentChatMessages";
import { AgentWorkflowPanel } from "./AgentWorkflowPanel";
import { findLatestWorkflowArtifact } from "./agentChatUtils";
import type { AgentStreamEvent } from "@/hooks/useCopilotSend";

function WaveAgentIcon() {
  return (
    <img
      src="/wave-app-icon.png"
      alt=""
      aria-hidden
      className="h-7 w-7 rounded-md object-cover"
    />
  );
}

export function AgentChatLayout({
  session,
  streamLog,
  streamEvents = [],
  streamText,
  busy,
  error,
  loading,
  input,
  onInputChange,
  onSend,
  onStop,
  onNewChat,
  onSelectSession,
  onApprove,
  onReject,
  onAnswer,
  approveBusy,
  header,
  oneTimeSecret,
  onDismissSecret,
}: {
  session: CopilotSessionDetail | null;
  streamLog: string[];
  streamEvents?: AgentStreamEvent[];
  streamText: string;
  busy: boolean;
  error?: string;
  loading?: boolean;
  input: string;
  onInputChange: (v: string) => void;
  onSend: () => void;
  onStop?: () => void;
  onNewChat: () => void;
  onSelectSession: (id: string) => void;
  onApprove: () => void;
  onReject: () => void;
  onAnswer?: (answer: string) => void;
  approveBusy?: boolean;
  header?: ReactNode;
  oneTimeSecret?: string | null;
  onDismissSecret?: () => void;
}) {
  const navigate = useNavigate();
  const [historyOpen, setHistoryOpen] = useState(false);
  const { t } = useTranslation("agent");
  const workflowArtifact = useMemo(
    () => findLatestWorkflowArtifact(session),
    [session],
  );

  const waitingApproval = !!session?.pending_action;


  if (loading) {
    return (
      <div className="flex h-[100dvh] w-full items-center justify-center bg-background text-sm text-muted-foreground md:h-full">
        {t("loadingSession")}
      </div>
    );
  }

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-background md:h-full">
      {/* 移动端顶栏 */}
      <header className="sticky top-0 z-20 flex shrink-0 items-center justify-between gap-3 bg-background px-3 py-2 md:hidden">
        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="!rounded-[var(--radius-sm)]"
            aria-label={t("backHome")}
            onClick={() => { void navigate("/home"); }}
          >
            <i className="far fa-arrow-left" aria-hidden />
          </Button>
          <Button type="button" size="xs" aria-label={t("newConversation.ariaLabel")} onClick={onNewChat}>
            <i className="fas fa-plus" aria-hidden />
            {t("newConversation.title")}
          </Button>
        </div>
        <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="!rounded-[var(--radius-sm)]"
            aria-label={t("chatHistory.ariaLabel")}
            onClick={() => setHistoryOpen(true)}
          >
            <i className="far fa-clock-rotate-left" aria-hidden />
          </Button>
      </header>

      <div className="flex min-h-0 w-full flex-1 flex-col md:flex-row">
        {/* 桌面窄侧栏 */}
        <div className="hidden w-[60px] shrink-0 flex-col items-center border-r border-border py-4 md:flex">
          <Link to="/home" aria-label={t("home.ariaLabel")} className="mb-4 shrink-0">
            <WaveAgentIcon />
          </Link>
          <div className="flex flex-1 flex-col items-center justify-between gap-4 py-2">
            <div className="flex flex-col items-center gap-4">
              <Button type="button" size="icon-xs" aria-label={t("newConversation.ariaLabel")} onClick={onNewChat}>
                <i className="fas fa-plus" aria-hidden />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="!rounded-[var(--radius-sm)]"
                aria-label={t("chatHistory.ariaLabel")}
                onClick={() => setHistoryOpen(true)}
              >
                <i className="far fa-clock-rotate-left" aria-hidden />
              </Button>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="!rounded-[var(--radius-sm)]"
              aria-label={t("backHome")}
              onClick={() => { void navigate("/home"); }}
            >
              <i className="far fa-arrow-left" aria-hidden />
            </Button>
          </div>
        </div>

        <main className="flex min-h-0 min-w-0 flex-1">
          <section
            className={workflowArtifact
              ? "relative flex min-h-0 min-w-0 flex-1 flex-col bg-background md:w-[520px] md:flex-none xl:w-[640px] 2xl:w-[680px]"
              : "relative flex min-h-0 min-w-0 flex-1 flex-col bg-background"}
          >
            {header}
            <div className="relative flex min-h-0 flex-1 flex-col">
              <AgentChatMessages
                session={session}
                streamLog={streamLog}
                streamEvents={streamEvents}
                streamText={streamText}
                busy={busy}
                error={error}
                onApprove={onApprove}
                onReject={onReject}
                onAnswer={onAnswer}
                approveBusy={approveBusy}
                oneTimeSecret={oneTimeSecret}
                onDismissSecret={onDismissSecret}
              />
              <AgentChatComposer
                value={input}
                onChange={onInputChange}
                onSend={onSend}
                onStop={busy ? onStop : undefined}
                busy={busy}
                disabled={waitingApproval}
                messageCount={session?.messages.length ?? 0}
                totalChars={
                  session?.messages.reduce(
                    (n, m) => n + (m.content?.text?.toString().length ?? 0),
                    0,
                  ) ?? 0
                }
              />
            </div>
          </section>

          {workflowArtifact ? (
            <div className="hidden min-h-0 min-w-0 flex-1 border-l border-border motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-right-3 motion-safe:duration-500 md:flex">
              <AgentWorkflowPanel artifact={workflowArtifact} />
            </div>
          ) : null}
        </main>
      </div>

      {/* 移动端底栏 */}
      <div className="flex shrink-0 items-center gap-2 border-t border-border bg-background px-2 py-3 md:hidden">
        <Link
          to="/home"
          aria-label={t("home.ariaLabel")}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-muted"
        >
          <WaveAgentIcon />
        </Link>
        <button
          type="button"
          aria-label={t("newConversation.ariaLabel")}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          onClick={onNewChat}
        >
          <i className="far fa-plus text-base" aria-hidden />
        </button>
        <div className="flex min-w-0 flex-1 items-center rounded-[var(--radius-lg)] bg-muted p-1">
          <span className="workflow-segment-active flex h-10 flex-1 shrink-0 items-center justify-center gap-1.5 px-3 text-sm font-medium">
            <i className="far fa-message text-xs" aria-hidden />
            {t("conversation")}
          </span>
        </div>
        <button
          type="button"
          aria-label={t("chatHistory.ariaLabel")}
          className="flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          onClick={() => setHistoryOpen(true)}
        >
          <i className="far fa-clock-rotate-left text-base" aria-hidden />
        </button>
        <Button variant="ghost" size="sm" className="relative shrink-0" asChild>
          <a href="mailto:support@wave.local" aria-label={t("feedback")}>
            <i className="far fa-face-smile" aria-hidden />
            <span>{t("feedback")}</span>
          </a>
        </Button>
      </div>

      <AgentChatHistory
        open={historyOpen}
        currentId={session?.id}
        onClose={() => setHistoryOpen(false)}
        onSelect={onSelectSession}
      />
    </div>
  );
}
