import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { CopilotAnnotationState, CopilotSessionDetail, CopilotSseEvent } from "@/types/api";
import { AgentChatComposer } from "./AgentChatComposer";
import { AgentChatHistory } from "./AgentChatHistory";
import { Button } from "@/components/ui/button";
import { AgentChatMessages } from "./AgentChatMessages";

export function AgentChatLayout({
  session,
  streamLog,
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
  onRespond,
  approveBusy,
  annotationState,
  liveEvents,
}: {
  session: CopilotSessionDetail | null;
  streamLog: string[];
  busy: boolean;
  error?: string;
  loading?: boolean;
  input: string;
  onInputChange: (v: string) => void;
  onSend: () => void;
  onStop?: () => void;
  onNewChat: () => void;
  onSelectSession: (id: string) => void;
  onApprove: (input: { editedArguments?: Record<string, unknown>; comment?: string }) => void;
  onReject: (comment?: string) => void;
  onRespond: (response: string) => void;
  approveBusy?: boolean;
  annotationState?: CopilotAnnotationState | null;
  liveEvents?: CopilotSseEvent[];
}) {
  const navigate = useNavigate();
  const [historyOpen, setHistoryOpen] = useState(false);

  const title =
    session?.goal_text?.trim() ||
    session?.messages.find((m) => m.role === "user")?.content?.text?.toString().slice(0, 48) ||
    "未命名对话";

  const waitingApproval = session?.status === "waiting_approval";

  if (loading) {
    return (
      <div className="flex h-[100dvh] w-full items-center justify-center bg-background text-sm text-muted-foreground md:h-full">
        加载会话…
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
            aria-label="返回首页"
            onClick={() => { void navigate("/home"); }}
          >
            <i className="far fa-arrow-left" aria-hidden />
          </Button>
          <Button type="button" size="xs" aria-label="新对话" onClick={onNewChat}>
            <i className="fas fa-plus" aria-hidden />
            新对话
          </Button>
        </div>
        <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="!rounded-[var(--radius-sm)]"
            aria-label="对话历史"
            onClick={() => setHistoryOpen(true)}
          >
            <i className="far fa-clock-rotate-left" aria-hidden />
          </Button>
      </header>

      <div className="flex min-h-0 flex-1 w-full flex-col md:flex-row">
        {/* 桌面窄侧栏 */}
        <div className="hidden w-[60px] shrink-0 flex-col items-center border-r border-border py-4 md:flex">
          <Link to="/home" aria-label="首页" className="mb-4 shrink-0">
            <svg className="h-6 w-6 text-primary" aria-hidden><use href="#logomark" /></svg>
          </Link>
          <div className="flex flex-1 flex-col items-center justify-between gap-4 py-2">
            <div className="flex flex-col items-center gap-4">
              <Button type="button" size="icon-xs" aria-label="新对话" onClick={onNewChat}>
                <i className="fas fa-plus" aria-hidden />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="!rounded-[var(--radius-sm)]"
                aria-label="对话历史"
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
              aria-label="返回首页"
              onClick={() => { void navigate("/home"); }}
            >
              <i className="far fa-arrow-left" aria-hidden />
            </Button>
          </div>
        </div>

        <section className="relative flex min-h-0 flex-1 flex-col border-border bg-background">
          <header className="hidden shrink-0 items-center gap-4 bg-background px-4 py-3 md:flex">
            <h1 className="min-w-0 flex-1 truncate text-2xl font-semibold leading-relaxed tracking-tight text-foreground">{title}</h1>
            <Button variant="ghost" size="sm" className="relative shrink-0" asChild>
              <a href="mailto:support@wave.local" aria-label="Feedback">
                <i className="far fa-comment-smile" aria-hidden />
                <span>Feedback</span>
              </a>
            </Button>
          </header>
          <div className="relative flex min-h-0 flex-1 flex-col">
            <AgentChatMessages
              session={session}
              streamLog={streamLog}
              busy={busy}
              error={error}
              onApprove={onApprove}
              onReject={onReject}
              onRespond={onRespond}
              approveBusy={approveBusy}
              annotationState={annotationState}
              liveEvents={liveEvents}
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
      </div>

      {/* 移动端底栏 */}
      <div className="flex shrink-0 items-center gap-2 border-t border-border bg-background px-2 py-3 md:hidden">
        <Link
          to="/home"
          aria-label="首页"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-muted"
        >
          <svg className="h-6 w-6 text-primary" aria-hidden><use href="#logomark" /></svg>
        </Link>
        <button
          type="button"
          aria-label="新对话"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          onClick={onNewChat}
        >
          <i className="far fa-plus text-base" aria-hidden />
        </button>
        <div className="flex min-w-0 flex-1 items-center rounded-[var(--radius-lg)] bg-muted p-1">
          <span className="workflow-segment-active flex h-10 flex-1 shrink-0 items-center justify-center gap-1.5 px-3 text-sm font-medium">
            <i className="far fa-message text-xs" aria-hidden />
            对话
          </span>
        </div>
        <button
          type="button"
          aria-label="对话历史"
          className="flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          onClick={() => setHistoryOpen(true)}
        >
          <i className="far fa-clock-rotate-left text-base" aria-hidden />
        </button>
        <Button variant="ghost" size="sm" className="relative shrink-0" asChild>
          <a href="mailto:support@wave.local" aria-label="Feedback">
            <i className="far fa-comment-smile" aria-hidden />
            <span>Feedback</span>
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
