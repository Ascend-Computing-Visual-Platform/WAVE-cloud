import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { listCopilotSessions } from "@/api/copilot";
import type { CopilotSessionSummary } from "@/types/api";
import { EXAMPLE_SOLUTIONS } from "./exampleSolutions";

type Tab = "conversations" | "examples";

export function HomeBottomPanel({
  onExampleSelect,
}: {
  onExampleSelect: (prompt: string) => void;
}) {
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>("examples");
  const [sessions, setSessions] = useState<CopilotSessionSummary[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [sessionsError, setSessionsError] = useState<string | null>(null);

  useEffect(() => {
    if (tab !== "conversations") return;
    let cancelled = false;
    void (async () => {
      try {
        if (!cancelled) {
          setLoadingSessions(true);
          setSessionsError(null);
        }
        const list = await listCopilotSessions();
        if (!cancelled) setSessions(list);
      } catch (e) {
        if (!cancelled) {
          const msg = e instanceof Error ? e.message : "加载失败";
          setSessionsError(msg);
          setSessions([]);
        }
      } finally {
        if (!cancelled) setLoadingSessions(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [tab]);

  return (
    <div className="relative flex w-full max-w-5xl flex-col gap-4 rounded-t-2xl border border-border/80 bg-background p-4 shadow-lg">
      <div className="flex items-center justify-between gap-2">
        <div className="flex gap-1">
          <button
            type="button"
            className={`btn2 small ${tab === "conversations" ? "purbo-ghost-selected" : "ghost"}`}
            onClick={() => setTab("conversations")}
          >
            对话记录
          </button>
          <button
            type="button"
            className={`btn2 small ${tab === "examples" ? "purbo-ghost-selected" : "ghost"}`}
            onClick={() => setTab("examples")}
          >
            示例
          </button>
        </div>
      </div>

      <div className="min-h-48 sm:min-h-64">
        {tab === "examples" && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {EXAMPLE_SOLUTIONS.map((ex) => (
              <button
                key={ex.id}
                type="button"
                className="group flex min-h-0 cursor-pointer flex-col gap-1 overflow-hidden rounded-xl border border-border bg-background p-2 text-left shadow-sm transition-all duration-200 hover:bg-muted/50"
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
          <div className="flex flex-col gap-2">
            {loadingSessions && (
              <p className="text-sm text-muted-foreground">加载对话记录…</p>
            )}
            {sessionsError && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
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
            {!loadingSessions && !sessionsError && sessions.length === 0 && (
              <p className="text-sm text-muted-foreground">暂无历史对话，在上方输入框开始构建。</p>
            )}
            {sessions.map((s) => (
              <button
                key={s.id}
                type="button"
                className="flex w-full items-center justify-between rounded-lg border border-border px-3 py-2 text-left text-sm hover:bg-muted/50"
                onClick={() => navigate(`/copilot?session=${encodeURIComponent(s.id)}`)}
              >
                <span className="truncate font-medium text-foreground">
                  {s.goal_text || "未命名会话"}
                </span>
                <span className="ml-2 shrink-0 text-xs text-muted-foreground">{s.status}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
