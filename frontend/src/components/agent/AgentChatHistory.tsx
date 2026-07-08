import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { listCopilotSessions } from "@/api/copilot";
import type { CopilotSessionSummary } from "@/types/api";
import { Button } from "@/components/ui/button";
import { ScrollAreaFill } from "@/components/ui/scroll-area";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { HistorySessionRow } from "./HistorySessionRow";

function HistoryHeader({
  title,
  sortOrder,
  onToggleSort,
}: {
  title: string;
  sortOrder: "newest" | "oldest";
  onToggleSort: () => void;
}) {
  const { t } = useTranslation("agent");
  return (
    <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--divider)] px-4 py-3">
      <h2 className="text-base font-semibold text-foreground md:text-sm md:font-medium">
        {title}
      </h2>
      <div className="flex shrink-0 items-center gap-0.5">
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          className="size-8 rounded-lg bg-[var(--surface-container)] text-muted-foreground shadow-none"
          aria-label={
            sortOrder === "newest" ? t("tips.sortNewestAria") : t("tips.sortOldestAria")
          }
          title={sortOrder === "newest" ? t("tips.sortNewestFirst") : t("tips.sortOldestFirst")}
          onClick={onToggleSort}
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
      </div>
    </div>
  );
}

function HistoryBody({
  loading,
  sessions,
  currentId,
  onSelect,
}: {
  loading: boolean;
  sessions: CopilotSessionSummary[];
  currentId?: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <ScrollAreaFill className="flex-1">
      <div className="p-3">
        {loading && (
          <p className="py-6 text-center text-sm text-muted-foreground">加载中…</p>
        )}
        {!loading && sessions.length === 0 && (
          <p className="py-6 text-center text-sm text-muted-foreground">暂无历史对话</p>
        )}
        {!loading && sessions.length > 0 && (
          <div className="flex flex-col gap-2">
            {sessions.map((s) => (
              <HistorySessionRow
                key={s.id}
                session={s}
                selected={s.id === currentId}
                onOpen={onSelect}
              />
            ))}
          </div>
        )}
      </div>
    </ScrollAreaFill>
  );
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

  const toggleSort = () => setSortOrder((o) => (o === "newest" ? "oldest" : "newest"));
  const handleSelect = (id: string) => { onSelect(id); onClose(); };

  if (docked) {
    return (
      <aside className="flex h-full w-[min(360px,90vw)] shrink-0 flex-col bg-[var(--surface-container-low)] md:w-68">
        <HistoryHeader title={t("chatHistoryTitle")} sortOrder={sortOrder} onToggleSort={toggleSort} />
        <HistoryBody loading={loading} sessions={sortedSessions} currentId={currentId} onSelect={handleSelect} />
      </aside>
    );
  }

  return (
    <Sheet open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <SheetContent
        side="left"
        variant="drawer"
        showCloseButton={false}
        className="w-[min(360px,90vw)] sm:w-72 p-0 gap-0"
      >
        <SheetHeader className="sr-only">
          <SheetTitle>{t("chatHistoryTitle")}</SheetTitle>
        </SheetHeader>
        <HistoryHeader title={t("chatHistoryTitle")} sortOrder={sortOrder} onToggleSort={toggleSort} />
        <HistoryBody loading={loading} sessions={sortedSessions} currentId={currentId} onSelect={handleSelect} />
      </SheetContent>
    </Sheet>
  );
}
