import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { getWorkspaceUsage } from "@/api/workspaces";
import { ShellNavTooltip } from "./ShellNavRailUi";
import { shellNavRailItemClass } from "./shellNavLinkClass";
import {
  getActiveWorkspaceId,
  subscribeActiveWorkspaceId,
} from "./workspaceActiveStorage";
import { cn } from "@/lib/utils";

export function CreditsBar() {
  const { t } = useTranslation("common");
  const { t: tw } = useTranslation("workflows");
  const [used, setUsed] = useState(0);
  const [limit, setLimit] = useState(15);
  const [resetLabel, setResetLabel] = useState("每月 1 日重置");

  useEffect(() => {
    let cancelled = false;

    async function loadUsage() {
      const wsId = getActiveWorkspaceId();
      if (!wsId) return;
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
    }

    void loadUsage();
    const unsub = subscribeActiveWorkspaceId(() => {
      void loadUsage();
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, []);

  const pct = limit > 0 ? Math.min(100, (used / limit) * 100) : 0;
  const creditsLabel = `${used} / ${limit} 额度`;

  return (
    <div className="shell-nav-credits mx-1.5 w-[calc(100%-0.75rem)]">
      <div
        className={cn(
          "shell-nav-credits-expanded flex flex-col gap-2 rounded-[var(--radius-lg)] bg-[var(--color-credits-bg)] p-2.5 ring-1 ring-[var(--color-credits-border)]/30",
        )}
      >
        <Link
          to="/workspace-settings/members"
          className="flex w-full flex-col gap-2 no-underline"
          title={t("tips.viewCreditsUsage")}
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
            {tw("tips.upgradePlan")}
          </Link>
        </Button>
      </div>

      <div className="shell-nav-credits-rail hidden flex-col overflow-hidden rounded-[var(--radius-md)] bg-[var(--color-credits-bg)] ring-1 ring-inset ring-[var(--color-credits-border)]/40">
        <ShellNavTooltip label={creditsLabel}>
          <Link
            to="/workspace-settings/members"
            className={cn(shellNavRailItemClass(false), "rounded-none hover:bg-[var(--color-credits-bg)]")}
            aria-label={creditsLabel}
          >
            <i className="far fa-coins text-xs text-[var(--color-credits-border)]" aria-hidden />
          </Link>
        </ShellNavTooltip>
        <ShellNavTooltip label={tw("tips.upgradePlan")}>
          <Link
            to="/workspace-settings/members"
            className={cn(
              shellNavRailItemClass(false),
              "rounded-none border-t border-[var(--color-credits-border)]/30 hover:bg-[var(--color-credits-bg)]",
            )}
            aria-label={tw("tips.upgradePlan")}
          >
            <i className="fas fa-arrow-up text-xs text-[var(--color-credits-border)]" aria-hidden />
          </Link>
        </ShellNavTooltip>
      </div>
    </div>
  );
}
