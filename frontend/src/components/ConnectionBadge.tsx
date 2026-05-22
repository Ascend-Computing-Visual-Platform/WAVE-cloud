import { useConnectionStore } from "@/stores/connectionStore";

const label: Record<string, string> = {
  online: "实时通道：在线",
  offline: "实时通道：离线",
  reconnecting: "实时通道：重连中",
};

const cls: Record<string, string> = {
  online: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200",
  offline: "bg-muted text-muted-foreground ring-1 ring-gray-200",
  reconnecting: "bg-amber-50 text-amber-800 ring-1 ring-amber-200",
};

export function ConnectionBadge() {
  const socketState = useConnectionStore((s) => s.socketState);
  const lastError = useConnectionStore((s) => s.lastError);
  return (
    <div className="flex items-center gap-2">
      <span className={`rounded-full px-3 py-1 text-xs ${cls[socketState]}`}>
        {label[socketState]}
      </span>
      {lastError ? (
        <span className="max-w-[420px] truncate text-xs text-muted-foreground" title={lastError}>
          {lastError}
        </span>
      ) : null}
    </div>
  );
}
