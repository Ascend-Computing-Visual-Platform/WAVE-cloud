import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { listCopilotSessions } from "@/api/copilot";
import type { CopilotSessionSummary } from "@/types/api";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ConversationCard } from "@/components/home/ConversationCard";
import { EXAMPLE_SOLUTIONS } from "./exampleSolutions";

type Tab = "conversations" | "examples";

export function HomeBottomPanel({
  onExampleSelect,
}: {
  onExampleSelect: (prompt: string) => void;
}) {
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>("conversations");
  const [sessions, setSessions] = useState<CopilotSessionSummary[] | null>(null);
  const [sessionsError, setSessionsError] = useState<string | null>(null);

  useEffect(() => {
    if (tab !== "conversations") return;
    let cancelled = false;
    void listCopilotSessions()
      .then((list) => {
        if (!cancelled) {
          setSessions(list);
          setSessionsError(null);
        }
      })
      .catch((e) => {
        if (!cancelled) {
          const msg = e instanceof Error ? e.message : "加载失败";
          setSessionsError(msg);
          setSessions([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [tab]);

  const loadingSessions =
    tab === "conversations" && sessions === null && sessionsError === null;

  function openSession(id: string) {
    navigate(`/copilot?session=${encodeURIComponent(id)}`);
  }

  return (
    <div
      className={cn(
        "relative flex w-full max-w-5xl flex-col gap-4 rounded-t-[var(--radius-xl)] border border-border/80 bg-card p-4 shadow-[var(--elevation-2)]",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex gap-1 rounded-full bg-muted/50 p-0.5">
          <Button
            type="button"
            size="xs"
            variant={tab === "conversations" ? "tonal" : "ghost"}
            className="rounded-full px-4"
            onClick={() => setTab("conversations")}
          >
            对话记录
          </Button>
          <Button
            type="button"
            size="xs"
            variant={tab === "examples" ? "tonal" : "ghost"}
            className="rounded-full px-4"
            onClick={() => setTab("examples")}
          >
            示例
          </Button>
        </div>
        {tab === "conversations" ? (
          <Button
            type="button"
            size="xs"
            variant="ghost"
            className="text-muted-foreground"
            aria-label="查看全部对话"
            onClick={() => navigate("/copilot")}
          >
            查看全部
          </Button>
        ) : null}
      </div>

      <div className="flex min-h-48 flex-col sm:min-h-64">
        {tab === "examples" && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {EXAMPLE_SOLUTIONS.map((ex) => (
              <button
                key={ex.id}
                type="button"
                className={cn(
                  "group flex min-h-0 w-full cursor-pointer flex-col gap-1 overflow-hidden rounded-xl border border-border bg-card p-2 text-left shadow-[var(--elevation-1)] transition-all duration-200",
                  "hover:bg-[var(--state-hover)] focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                )}
                onClick={() => onExampleSelect(ex.prompt)}
              >
                <div className="relative aspect-video min-h-0 shrink-0 overflow-hidden rounded-md bg-muted">
                  <img
                    src={ex.poster}
                    alt=""
                    className="absolute inset-0 h-full w-full object-cover opacity-90 transition-opacity group-hover:opacity-100"
                  />
                </div>
                <div className="flex flex-col gap-0.5 px-2 py-1">
                  <p className="truncate text-sm font-medium text-foreground">{ex.title}</p>
                  <p className="text-xs text-muted-foreground">{ex.description}</p>
                </div>
              </button>
            ))}
          </div>
        )}

        {tab === "conversations" && (
          <div className="flex min-h-48 flex-col sm:min-h-64">
            {loadingSessions && (
              <p className="py-8 text-center text-sm text-muted-foreground">加载对话记录…</p>
            )}
            {sessionsError && (
              <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {sessionsError.includes("503") || sessionsError.includes("未启用") ? (
                  <>
                    Copilot 未启用。请在服务端配置 <code>COPILOT_ENABLED=true</code> 与{" "}
                    <code>OPENAI_API_KEY</code>（见项目文档 copilot.md）。
                  </>
                ) : (
                  sessionsError
                )}
              </div>
            )}
            {!loadingSessions && !sessionsError && sessions?.length === 0 && (
              <p className="py-8 text-center text-sm text-muted-foreground">
                暂无历史对话，在上方输入框开始构建。
              </p>
            )}
            {!loadingSessions && !sessionsError && sessions && sessions.length > 0 && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {sessions.map((s) => (
                  <ConversationCard key={s.id} session={s} onOpen={openSession} />
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
