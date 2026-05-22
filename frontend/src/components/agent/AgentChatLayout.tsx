import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { PRODUCT_NAME } from "@/brand";
import type { CopilotSessionDetail } from "@/types/api";
import { AgentChatComposer } from "./AgentChatComposer";
import { AgentChatHistory } from "./AgentChatHistory";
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
  approveBusy,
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
  onApprove: () => void;
  onReject: () => void;
  approveBusy?: boolean;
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
      <div className="sticky top-0 z-20 flex shrink-0 items-center justify-between border-b border-border bg-background px-3 py-2 md:hidden">
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="btn2 small ghost square relative"
              aria-label="返回首页"
              onClick={() => navigate("/home")}
            >
              <i className="far fa-arrow-left" aria-hidden />
            </button>
            <button
              type="button"
              className="btn2 xsmall primary relative"
              aria-label="新对话"
              onClick={onNewChat}
            >
              <i className="fas fa-plus" aria-hidden />
              新对话
            </button>
          </div>
          <button
            type="button"
            className="btn2 small ghost square relative"
            aria-label="对话历史"
            onClick={() => setHistoryOpen(true)}
          >
            <i className="far fa-clock-rotate-left" aria-hidden />
          </button>
      </div>

      <div className="flex min-h-0 flex-1 w-full flex-col md:flex-row">
        {/* 桌面窄侧栏 */}
        <div className="hidden w-[60px] shrink-0 flex-col items-center border-r border-border py-4 md:flex">
          <Link to="/home" aria-label="首页" className="mb-4 shrink-0">
            <img src="/images/logomark-purple.svg" alt={PRODUCT_NAME} className="h-6 w-6" />
          </Link>
          <div className="flex flex-col items-center gap-4">
            <button
              type="button"
              className="btn2 xsmall primary circle relative"
              aria-label="新对话"
              onClick={onNewChat}
            >
              <i className="fas fa-plus" aria-hidden />
            </button>
            <button
              type="button"
              className="btn2 small ghost square relative"
              aria-label="对话历史"
              onClick={() => setHistoryOpen(true)}
            >
              <i className="far fa-clock-rotate-left" aria-hidden />
            </button>
          </div>
          <div className="flex flex-1 flex-col items-center justify-end gap-1">
            <button
              type="button"
              className="btn2 small ghost square relative"
              aria-label="返回首页"
              onClick={() => navigate("/home")}
            >
              <i className="far fa-arrow-left" aria-hidden />
            </button>
          </div>
        </div>

        {/* 主聊天列 */}
        <div className="relative flex min-h-0 flex-1 flex-col border-border bg-background">
          <div className="hidden h-12 shrink-0 items-center gap-2 bg-background px-4 md:flex">
            <p className="flex-1 truncate text-sm font-normal text-foreground">{title}</p>
            <a
              href="mailto:support@wave.local"
              className="btn2 small ghost relative shrink-0"
              aria-label="反馈"
            >
              <i className="far fa-comment-smile" aria-hidden />
              <span>反馈</span>
            </a>
          </div>

          <div className="relative flex min-h-0 flex-1 flex-col">
            <AgentChatMessages
              session={session}
              streamLog={streamLog}
              busy={busy}
              error={error}
              onApprove={onApprove}
              onReject={onReject}
              approveBusy={approveBusy}
            />
            <AgentChatComposer
              value={input}
              onChange={onInputChange}
              onSend={onSend}
              onStop={busy ? onStop : undefined}
              busy={busy}
              disabled={waitingApproval}
            />
          </div>
        </div>
      </div>

      {/* 移动端底栏 */}
      <div className="flex shrink-0 items-center gap-2 border-t border-border bg-background px-2 py-3 md:hidden">
        <Link
          to="/home"
          aria-label="首页"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-muted"
        >
          <img src="/images/logomark-purple.svg" alt={PRODUCT_NAME} className="h-6 w-6" />
        </Link>
        <button
          type="button"
          aria-label="新对话"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          onClick={onNewChat}
        >
          <i className="far fa-plus text-base" aria-hidden />
        </button>
        <div className="flex min-w-0 flex-1 items-center rounded-xl bg-purple-100 p-1">
          <span className="flex h-10 flex-1 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-background px-3 text-sm font-medium text-purple-700 shadow-sm">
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
