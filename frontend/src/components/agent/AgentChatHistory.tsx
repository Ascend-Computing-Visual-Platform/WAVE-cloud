import { useEffect, useState } from "react";
import { listCopilotSessions } from "@/api/copilot";
import type { CopilotSessionSummary } from "@/types/api";
import { Button } from "@/components/ui/button";
import { ConversationCard } from "@/components/home/ConversationCard";
import { cn } from "@/lib/utils";

export function AgentChatHistory({
  open,
  currentId,
  onClose,
  onSelect,
}: {
  open: boolean;
  currentId?: string | null;
  onClose: () => void;
  onSelect: (id: string) => void;
}) {
  const [sessions, setSessions] = useState<CopilotSessionSummary[]>([]);
  const [loading, setLoading] = useState(false);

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

  if (!open) return null;

  function handleSelect(id: string) {
    onSelect(id);
    onClose();
  }

  return (
    <>
      <button
        type="button"
        className="fixed inset-0 z-40 bg-foreground/20 md:left-[60px]"
        aria-label="关闭历史"
        onClick={onClose}
      />
      <aside
        className={cn(
          "fixed left-0 top-0 z-50 flex h-full w-[min(360px,90vw)] flex-col border-r border-border bg-card shadow-[var(--elevation-3)] md:left-[60px]",
        )}
      >
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 className="text-sm font-medium text-foreground">对话历史</h2>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="关闭"
            onClick={onClose}
          >
            <i className="far fa-xmark" aria-hidden />
          </Button>
        </div>
        <div className="flex-1 overflow-y-auto p-3">
          {loading && (
            <p className="py-6 text-center text-sm text-muted-foreground">加载中…</p>
          )}
          {!loading && sessions.length === 0 && (
            <p className="py-6 text-center text-sm text-muted-foreground">暂无历史对话</p>
          )}
          {!loading && sessions.length > 0 && (
            <div className="flex flex-col gap-3">
              {sessions.map((s) => (
                <ConversationCard
                  key={s.id}
                  session={s}
                  onOpen={handleSelect}
                  className={cn(
                    s.id === currentId &&
                      "border-primary/40 bg-secondary ring-1 ring-primary/20",
                  )}
                />
              ))}
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
