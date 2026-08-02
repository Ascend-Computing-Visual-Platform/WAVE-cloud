import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { getWorkspace, getWorkspaceUsage } from "@/api/workspaces";
import type { WorkspaceUsage } from "@/api/workspaces";
import { getActiveWorkspaceId } from "@/components/shell/workspaceActiveStorage";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCard } from "@/components/ui/stat-card";
import { WorkspaceSettingsTitle } from "./WorkspaceSettingsTitle";
import { settingsPageClass } from "./membersConstants";

export function WorkspaceUsageTab() {
  const { t } = useTranslation("workspace");
  const wsSlug = getActiveWorkspaceId();
  const [workspaceName, setWorkspaceName] = useState(t("defaultWorkspaceName"));
  const [usage, setUsage] = useState<WorkspaceUsage | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!wsSlug) return;
    let cancelled = false;
    Promise.all([getWorkspace(wsSlug), getWorkspaceUsage(wsSlug)])
      .then(([ws, u]) => {
        if (!cancelled) { setWorkspaceName(ws.name); setUsage(u); }
      })
      .catch(() => {
        if (!cancelled) setWorkspaceName(t("defaultWorkspaceName"));
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [wsSlug, t]);

  if (!wsSlug) {
    return (
      <div className={settingsPageClass}>
        <EmptyState title={t("noWorkspaceSelected")} description={t("noWorkspaceSelectedDesc")} />
      </div>
    );
  }

  const used = usage?.used ?? 0;
  const limit = usage?.limit ?? 15;
  const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  const apiCalls = usage?.api_calls ?? 0;
  const storageUsed = usage?.storage_used_gb ?? 0;
  const storageLimit = usage?.storage_limit_gb ?? 50;

  const breakdownRows = usage?.breakdown
    ? [
        usage.breakdown.inference,
        usage.breakdown.training,
        usage.breakdown.deployment,
        usage.breakdown.storage,
      ]
    : [];

  return (
    <div className={settingsPageClass}>
      <WorkspaceSettingsTitle workspaceName={workspaceName} />

      <div className="flex flex-col gap-6">
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {loading ? (
            Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-28 rounded-[var(--radius-lg)]" />
            ))
          ) : (
            <>
              <StatCard
                title={t("usageCreditsUsed")}
                value={String(used)}
                metadata={[{ icon: "far fa-circle-info", text: t("usageOfCredits", { total: limit }) }]}
                icon="far fa-coins"
              />
              <StatCard
                title={t("usageApiCalls")}
                value={apiCalls.toLocaleString()}
                metadata={[{ icon: "far fa-clock", text: t("usageThisPeriod") }]}
                icon="far fa-arrow-right-arrow-left"
              />
              <StatCard
                title={t("usageStorage")}
                value={`${storageUsed} GB`}
                metadata={[{ icon: "far fa-hard-drive", text: t("usageOfStorage", { total: storageLimit }) }]}
                icon="far fa-hard-drive"
              />
            </>
          )}
        </section>

        <Card>
          <CardHeader>
            <h2 className="text-lg font-semibold text-foreground">{t("usage")}</h2>
            <p className="text-sm text-muted-foreground">{t("usageDesc")}</p>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">{t("usageCreditsMonthly")}</span>
                <span className="font-medium text-foreground">{used} / {limit}</span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-container-high)]">
                <div
                  className="h-full rounded-full bg-[var(--color-brand)] transition-all duration-500"
                  style={{ width: `${pct}%` }}
                />
              </div>
              {usage?.reset_label && (
                <p className="text-xs text-muted-foreground">{usage.reset_label}</p>
              )}
            </div>

            <div className="mt-4 overflow-hidden rounded-[var(--radius-md)] border border-[var(--divider)]">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[var(--divider)] bg-[var(--surface-container)]">
                    <th className="px-4 py-2.5 text-left font-medium text-foreground">{t("usageCategory")}</th>
                    <th className="px-4 py-2.5 text-left font-medium text-foreground">{t("usageUsage")}</th>
                    <th className="px-4 py-2.5 text-left font-medium text-foreground">{t("usageCredits")}</th>
                  </tr>
                </thead>
                <tbody>
                  {breakdownRows.map((row) => (
                    <tr key={row.label} className="border-b border-[var(--divider)] last:border-0">
                      <td className="px-4 py-2.5 text-foreground">{row.label}</td>
                      <td className="px-4 py-2.5 text-muted-foreground">{row.usage}</td>
                      <td className="px-4 py-2.5 font-mono text-foreground">{row.credits}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <Button type="button" variant="outline" size="sm" className="w-fit gap-1.5" asChild>
              <Link to="/workspace-settings/plan">
                <i className="far fa-credit-card" aria-hidden />
                {t("usageManagePlan")}
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
