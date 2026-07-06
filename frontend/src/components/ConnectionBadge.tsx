import { useTranslation } from "react-i18next";
import { useConnectionStore } from "@/stores/connectionStore";

const cls: Record<string, string> = {
  online: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200",
  offline: "bg-muted text-muted-foreground ring-1 ring-border",
  reconnecting: "bg-amber-50 text-amber-800 ring-1 ring-amber-200",
};

const labelKey: Record<string, string> = {
  online: "connectionOnline",
  offline: "connectionOffline",
  reconnecting: "connectionReconnecting",
};

export function ConnectionBadge() {
  const { t } = useTranslation("common");
  const socketState = useConnectionStore((s) => s.socketState);
  const lastError = useConnectionStore((s) => s.lastError);
  return (
    <div className="flex items-center gap-2">
      <span className={`rounded-full px-3 py-1 text-xs ${cls[socketState]}`}>
        {t(labelKey[socketState] ?? "connectionOffline")}
      </span>
      {lastError ? (
        <span className="max-w-[420px] truncate text-xs text-muted-foreground" title={lastError}>
          {lastError}
        </span>
      ) : null}
    </div>
  );
}
