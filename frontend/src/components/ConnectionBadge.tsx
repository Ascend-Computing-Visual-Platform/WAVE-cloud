import { useConnectionStore } from "@/stores/connectionStore";

const label: Record<string, string> = {
  online: "实时通道：在线",
  offline: "实时通道：离线",
  reconnecting: "实时通道：重连中",
};

const cls: Record<string, string> = {
  online: "bg-emerald-600/15 text-emerald-200 ring-1 ring-emerald-500/30",
  offline: "bg-zinc-700/40 text-zinc-200 ring-1 ring-zinc-500/20",
  reconnecting: "bg-amber-600/15 text-amber-200 ring-1 ring-amber-500/30",
};

export function ConnectionBadge() {
  const socketState = useConnectionStore((s) => s.socketState);
  const lastError = useConnectionStore((s) => s.lastError);
  return (
    <div className="flex items-center gap-2">
      <span className={`rounded-full px-3 py-1 text-xs ${cls[socketState]}`}>{label[socketState]}</span>
      {lastError ? <span className="max-w-[420px] truncate text-xs text-zinc-400" title={lastError}>{lastError}</span> : null}
    </div>
  );
}
