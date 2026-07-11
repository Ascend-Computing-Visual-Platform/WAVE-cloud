import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { listCopilotSessions } from "@/api/copilot";
import type { CopilotSessionSummary } from "@/types/api";
import { Button } from "@/components/ui/button";
import { ScrollAreaFill } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { HistorySessionRow } from "./HistorySessionRow";

export function AgentChatHistory({
  open,
  docked = false,
  currentId,
  onClose,
  onSelect,
  onDeleted,
}: {
  open: boolean;
  docked?: boolean;
  currentId?: string | null;
  onClose: () => void;
  onSelect: (id: string) => void;
  onDeleted?: (id: string) => void;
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

  function handleDeleted(id: string) {
    setSessions((prev) => prev.filter((s) => s.id !== id));
    onDeleted?.(id);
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
      aria-label="对话历史"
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
            aria-label="关闭"
            onClick={onClose}
          >
            <i className="far fa-xmark" aria-hidden />
          </Button>
        </div>
      </header>
      <ScrollAreaFill className="flex-1">
        <div className="p-3">
          {loading && (
            <p className="py-6 text-center text-sm text-muted-foreground">加载中…</p>
          )}
          {!loading && sortedSessions.length === 0 && (
            <p className="py-6 text-center text-sm text-muted-foreground">暂无历史对话</p>
          )}
          {!loading && sortedSessions.length > 0 && (
            <div className="flex flex-col gap-2">
              {sortedSessions.map((s) => (
                <HistorySessionRow
                  key={s.id}
                  session={s}
                  selected={s.id === currentId}
                  onOpen={handleSelect}
                  onDeleted={handleDeleted}
                />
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
        aria-label="关闭历史"
        onClick={onClose}
      />
      {panel}
    </>
  );
}
