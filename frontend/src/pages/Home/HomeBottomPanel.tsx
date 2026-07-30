import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { IS_WAVE_CLIENT } from "@/brand";
import { listCopilotSessions } from "@/api/copilot";
import type { CopilotSessionSummary } from "@/types/api";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ConversationCard } from "@/components/home/ConversationCard";
import { EXAMPLE_SOLUTIONS } from "./exampleSolutions";

type Tab = "conversations" | "examples";

function ExampleCard({
  example,
  onSelect,
}: {
  example: (typeof EXAMPLE_SOLUTIONS)[number];
  onSelect: (prompt: string) => void;
}) {
  const [imageError, setImageError] = useState(!example.poster);

  return (
    <Button
      type="button"
      variant="ghost"
      className="group flex h-auto min-h-0 w-full min-w-0 flex-col gap-1 overflow-hidden rounded-xl bg-muted/40 p-2 text-left transition-colors hover:bg-muted/70"
      onClick={() => onSelect(example.prompt)}
    >
      <div className="relative aspect-video min-h-0 w-full shrink-0 overflow-hidden rounded-md bg-muted/50">
        {imageError ? (
          <div className="absolute inset-0 flex items-center justify-center">
            <i className="far fa-image text-3xl text-muted-foreground/40" aria-hidden />
          </div>
        ) : (
          <img
            src={example.poster}
            alt=""
            className="absolute inset-0 h-full w-full object-cover opacity-90 transition-opacity group-hover:opacity-100"
            onError={() => setImageError(true)}
          />
        )}
      </div>

      <div className="flex w-full min-w-0 flex-col gap-0.5 px-2 py-1">
        <p className="truncate text-sm font-medium text-foreground">
          {example.title}
        </p>
        <p className="line-clamp-2 break-all text-xs text-muted-foreground">
          {example.description}
        </p>
      </div>
    </Button>
  );
}

export function HomeBottomPanel({
  onExampleSelect,
}: {
  onExampleSelect: (prompt: string) => void;
}) {
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>(
    IS_WAVE_CLIENT ? "examples" : "conversations",
  );
  const [sessions, setSessions] = useState<CopilotSessionSummary[] | null>(null);
  const [sessionsError, setSessionsError] = useState<string | null>(null);
  const [animKey, setAnimKey] = useState(0);
  const [animDir, setAnimDir] = useState<1 | -1>(1);

  useEffect(() => {
    if (IS_WAVE_CLIENT) return;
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
    void navigate(`/agent?session=${encodeURIComponent(id)}`);
  }

  function switchTab(next: Tab) {
    if (next === tab) return;
    const tabOrder: Tab[] = ["conversations", "examples"];
    const dir = tabOrder.indexOf(next) > tabOrder.indexOf(tab) ? 1 : -1;
    setAnimDir(dir);
    setAnimKey((k) => k + 1);
    setTab(next);
  }

  return (
    <div className="flex w-full flex-col gap-4 rounded-t-xl border border-white/[0.08] bg-[var(--surface-container)]/90 p-4 shadow-[0_-12px_40px_-12px_rgba(0,0,0,0.5)] backdrop-blur-xl max-h-[50vh]">
      <div className="flex shrink-0 items-center justify-between gap-2">
        <div className="flex gap-1 rounded-full bg-muted/50 p-0.5">
          {!IS_WAVE_CLIENT ? (
          <Button
            type="button"
            size="xs"
            variant={tab === "conversations" ? "tonal" : "ghost"}
            className="rounded-full px-4"
            onClick={() => switchTab("conversations")}
          >
            对话记录
          </Button>
          ) : null}
          <Button
            type="button"
            size="xs"
            variant={tab === "examples" ? "tonal" : "ghost"}
            className="rounded-full px-4"
            onClick={() => switchTab("examples")}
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
            onClick={() => { void navigate("/agent"); }}
          >
            查看全部
          </Button>
        ) : null}
      </div>

      <div className="relative flex flex-col overflow-y-auto">
        <div
          key={animKey}
          className={cn(
            "flex flex-1 flex-col",
            "animate-[tabSlideIn_0.35s_cubic-bezier(0.16,1,0.3,1)_both]",
          )}
          style={{ "--tab-dir": animDir } as React.CSSProperties}
        >
          {tab === "examples" && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {EXAMPLE_SOLUTIONS.map((ex) => (
                <ExampleCard
                  key={ex.id}
                  example={ex}
                  onSelect={onExampleSelect}
                />
              ))}
            </div>
          )}

          {tab === "conversations" && (
            <div className="flex min-h-48 flex-col sm:min-h-64">
              {loadingSessions && (
                <p className="py-8 text-center text-sm text-muted-foreground">加载对话记录…</p>
              )}
              {sessionsError && (
                <div className="rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {sessionsError.includes("503") || sessionsError.includes("未启用") ? (
                    <>
                      WAVE Agent 未启用。请在服务端配置 <code>VELA_ENABLED=true</code>；
                      系统 LLM 配置见 <code>docs/configuration.md</code>。
                    </>
                  ) : (
                    sessionsError
                  )}
                </div>
              )}
              {!loadingSessions && !sessionsError && sessions?.length === 0 && (
                <div className="flex flex-col items-center gap-2 py-8 text-center">
                  <i className="far fa-comments text-2xl text-muted-foreground/30" aria-hidden />
                  <p className="text-sm text-muted-foreground">
                    暂无历史对话
                  </p>
                  <p className="text-xs text-muted-foreground/60">
                    在上方输入框描述你想构建的视觉 AI 应用。
                  </p>
                </div>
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
    </div>
  );
}
