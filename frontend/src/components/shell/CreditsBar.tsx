import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { getWorkspaceUsage } from "@/api/workspaces";
import { getActiveWorkspaceId } from "./workspaceActiveStorage";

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
    <div className="mx-2 flex w-[calc(100%-1rem)] flex-col gap-2 rounded-[var(--radius-lg)] bg-[var(--color-credits-bg)] p-3 shadow-[var(--elevation-1)] ring-1 ring-[var(--color-credits-border)]/30">
      <Link
        to="/workspace-settings/members"
        className="flex w-full flex-col gap-2 no-underline"
        title="查看额度使用"
      >
        <div className="flex items-baseline gap-1.5 font-medium text-foreground">
          <i className="far fa-coins text-sm text-[var(--color-credits-border)]" />
          <span className="font-mono text-sm">{used}</span>
          <span className="text-xs text-muted-foreground">/ {limit} 额度</span>
        </div>
        <div className="h-1 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-primary transition-all duration-200"
            style={{ width: `${pct}%` }}
          />
        </div>
        <div className="text-xs text-muted-foreground">{resetLabel}</div>
      </Link>
      <Button variant="tonal" size="sm" className="w-full" asChild>
        <Link to="/workspace-settings/members">
          <i className="fas fa-arrow-up text-xs" />
          升级
        </Link>
      </Button>
    </div>
  );
}
