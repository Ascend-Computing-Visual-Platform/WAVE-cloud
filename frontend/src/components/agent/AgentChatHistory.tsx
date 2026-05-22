import { useEffect, useState } from "react";
import { listCopilotSessions } from "@/api/copilot";
import type { CopilotSessionSummary } from "@/types/api";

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

  return (
    <>
      <button
        type="button"
        className="fixed inset-0 z-40 bg-black/20 md:left-[60px]"
        aria-label="关闭历史"
        onClick={onClose}
      />
      <aside className="fixed left-0 top-0 z-50 flex h-full w-[min(320px,85vw)] flex-col border-r border-gray-200 bg-white shadow-xl md:left-[60px]">
        <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
          <h2 className="text-sm font-semibold text-gray-900">对话历史</h2>
          <button
            type="button"
            className="btn2 small ghost square relative"
            aria-label="关闭"
            onClick={onClose}
          >
            <i className="far fa-xmark" aria-hidden />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-2">
          {loading && <p className="px-2 py-4 text-sm text-gray-500">加载中…</p>}
          {!loading && sessions.length === 0 && (
            <p className="px-2 py-4 text-sm text-gray-500">暂无历史对话</p>
          )}
          {sessions.map((s) => (
            <button
              key={s.id}
              type="button"
              className={`mb-1 w-full rounded-lg px-3 py-2.5 text-left text-sm transition-colors hover:bg-gray-100 ${
                s.id === currentId ? "bg-purple-50 text-brand" : "text-gray-800"
              }`}
              onClick={() => {
                onSelect(s.id);
                onClose();
              }}
            >
              <div className="truncate font-medium">
                {s.goal_text?.trim() || "未命名对话"}
              </div>
              <div className="mt-0.5 truncate text-xs text-gray-500">{s.status}</div>
            </button>
          ))}
        </div>
      </aside>
    </>
  );
}
