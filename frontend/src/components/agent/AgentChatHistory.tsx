import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { listCopilotSessions } from "@/api/copilot";
import type { CopilotSessionSummary } from "@/types/api";
import { Button } from "@/components/ui/button";
import { ScrollAreaFill } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { emptyStateClass } from "@/lib/m3Classes";

function formatRelativeTime(iso: string, t: (key: string, opts?: Record<string, unknown>) => string): string {
  try {
    const d = new Date(iso);
    const now = new Date();
    const diff = now.getTime() - d.getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return t("justNow");
    if (mins < 60) return t("minutesAgo", { count: mins });
    const hours = Math.floor(mins / 60);
    if (hours < 24) return t("hoursAgo", { count: hours });
    const days = Math.floor(hours / 24);
    if (days < 30) return t("daysAgo", { count: days });
    return d.toLocaleDateString("zh-CN");
  } catch {
    return "—";
  }
}

export function AgentChatHistory({
  open,
  docked = false,
  currentId,
  onClose,
  onSelect,
}: {
  open: boolean;
  docked?: boolean;
  currentId?: string | null;
  onClose: () => void;
  onSelect: (id: string) => void;
}) {
  const { t } = useTranslation("agent");
  const [sessions, setSessions] = useState<CopilotSessionSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest">("newest");

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void (async () => {
      setLoading(true);
      try {
        const list = await listCopilotSessions();
        if (!cancelled) setSessions(list);
      } catch {
        if (!cancelled) setSessions([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open]);

  const sortedSessions = useMemo(() => {
    const copy = [...sessions];
    copy.sort((a, b) => {
      const ta = a.updated_at ? Date.parse(a.updated_at) : 0;
      const tb = b.updated_at ? Date.parse(b.updated_at) : 0;
      return sortOrder === "newest" ? tb - ta : ta - tb;
    });
    return copy;
  }, [sessions, sortOrder]);

  function handleSelect(id: string) {
    onSelect(id);
    onClose();
  }

  const panel = (
    <aside
      data-state={open ? "open" : "closed"}
      className={cn(
        "flex h-full w-[min(360px,90vw)] shrink-0 flex-col border-r border-border bg-card",
        docked
          ? "relative z-auto shadow-none md:w-68"
          : "fixed left-0 top-0 z-50 shadow-lg md:w-68",
        !docked &&
          "data-[state=open]:animate-[panelSlideIn_0.3s_cubic-bezier(0.16,1,0.3,1)_both] data-[state=closed]:animate-[panelSlideOut_0.3s_cubic-bezier(0.16,1,0.3,1)_both]",
      )}
      aria-label={t("chatHistoryPanelAria")}
    >
      <header className="flex shrink-0 items-center justify-between gap-2 px-4 py-3">
        <h2 className="text-base font-semibold text-foreground md:text-sm md:font-medium">
          {t("chatHistoryTitle")}
        </h2>
        <div className="flex shrink-0 items-center gap-0.5">
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            className="size-8 rounded-lg border-border bg-card text-muted-foreground shadow-none"
            aria-label={
              sortOrder === "newest" ? t("tips.sortNewestAria") : t("tips.sortOldestAria")
            }
            title={sortOrder === "newest" ? t("tips.sortNewestFirst") : t("tips.sortOldestFirst")}
            onClick={() =>
              setSortOrder((o) => (o === "newest" ? "oldest" : "newest"))
            }
          >
            <i
              className={cn(
                "far text-sm",
                sortOrder === "newest"
                  ? "fa-arrow-down-wide-short"
                  : "fa-arrow-up-wide-short",
              )}
              aria-hidden
            />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="size-8 rounded-lg text-muted-foreground"
            aria-label={t("closePanel")}
            onClick={onClose}
          >
            <i className="far fa-xmark" aria-hidden />
          </Button>
        </div>
      </header>
      <ScrollAreaFill className="flex-1">
        <div className="p-3">
          {loading && (
            <div className={emptyStateClass}>
            <p className="text-sm text-muted-foreground">{t("loadingHistory")}</p>
          </div>
          )}
          {!loading && sortedSessions.length === 0 && (
            <div className={emptyStateClass}>
            <p className="text-sm text-muted-foreground">{t("noHistory")}</p>
          </div>
          )}
          {!loading && sortedSessions.length > 0 && (
            <div className="flex flex-col gap-2">
              {sortedSessions.map((s) => (
                <div
                  key={s.id}
                  role="button"
                  tabIndex={0}
                  className={cn(
                    "group flex w-full min-w-0 cursor-pointer gap-1 rounded-xl p-2 text-left transition-colors",
                    "hover:bg-[var(--state-hover)]",
                    "focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    s.id === currentId && "bg-secondary ring-1 ring-primary/25",
                  )}
                  onClick={() => handleSelect(s.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleSelect(s.id);
                    }
                  }}
                >
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-md border border-transparent bg-muted text-muted-foreground transition-colors group-hover:bg-[var(--surface-container-high)]">
                    <i className="far fa-message text-sm" />
                  </div>
                  <div className="ml-2 mt-0.5 flex min-w-0 flex-1 flex-col items-start gap-1">
                    <span className="line-clamp-1 w-full break-all text-sm font-medium leading-tight text-foreground">
                      {s.goal_text || t("defaultConversationTitle")}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {s.updated_at ? formatRelativeTime(s.updated_at, t) : "—"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </ScrollAreaFill>
    </aside>
  );

  if (docked) return panel;

  if (!open) return null;

  return (
    <>
      <button
        type="button"
        className="fixed inset-0 z-40 animate-[overlayFadeIn_0.3s_ease-out_both] bg-foreground/20"
        aria-label={t("closeHistory")}
        onClick={onClose}
      />
      {panel}
    </>
  );
}
