import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getWorkspaceUsage } from "@/api/workspaces";
import { getActiveWorkspaceId } from "./WorkspaceSwitcher";

export function CreditsBar() {
  const [used, setUsed] = useState(0);
  const [limit, setLimit] = useState(15);
  const [resetLabel, setResetLabel] = useState("每月 1 日重置");

  useEffect(() => {
    const wsId = getActiveWorkspaceId();
    if (!wsId) return;
    let cancelled = false;
    void (async () => {
      try {
        const u = await getWorkspaceUsage(wsId);
        if (!cancelled) {
          setUsed(u.used);
          setLimit(u.limit);
          setResetLabel(u.reset_label);
        }
      } catch {
        if (!cancelled) {
          setUsed(0);
          setLimit(15);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const pct = limit > 0 ? Math.min(100, (used / limit) * 100) : 0;

  return (
    <div className="flex w-full flex-col gap-0 rounded-lg bg-[var(--color-credits-bg)] ring-1 ring-inset ring-[var(--color-credits-border)] transition-colors hover:bg-[var(--color-credits-bg-hover)]">
      <Link
        to="/workspace-settings"
        className="group relative flex w-full flex-col gap-1.5 border-b border-[var(--color-credits-divider)] px-3 py-2.5"
      >
        <div className="flex items-baseline gap-1.5 font-medium">
          <i className="far fa-coins text-xs text-amber-300" />
          <span className="font-mono text-[13px] font-normal text-white">{used}</span>
          <span className="font-mono text-[10px] font-medium text-gray-300">/ {limit} 额度</span>
        </div>
        <div className="h-1 overflow-hidden rounded-full bg-gray-700">
          <div
            className="h-full bg-amber-300 transition-all duration-200"
            style={{ width: `${pct}%` }}
          />
        </div>
        <div className="text-[11px] font-normal text-gray-300">{resetLabel}</div>
      </Link>
      <div className="flex items-center justify-center py-1.5">
        <button
          type="button"
          className="flex items-center gap-1.5 text-xs font-medium text-amber-100 hover:text-white"
        >
          <i className="fas fa-arrow-up text-[10px]" />
          <span>升级方案</span>
        </button>
      </div>
    </div>
  );
}
