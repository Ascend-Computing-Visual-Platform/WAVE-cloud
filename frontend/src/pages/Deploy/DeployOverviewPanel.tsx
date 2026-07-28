import { useCallback, useEffect, useMemo, useState, startTransition } from "react";
import { useTranslation } from "react-i18next";
import i18n from "@/i18n";
import { Link, useNavigate, type NavigateFunction } from "react-router-dom";
import { toast } from "sonner";
import { createDeployKey, listDeployKeys } from "@/api/deploy";
import { listWorkflows, type WorkflowSummary } from "@/api/workflows";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { DataGrid, type GridColDef } from "@/components/ui/datagrid";
import { LineTabs } from "@/components/ui/line-tabs";
import type { DeployTab } from "./deployConfig";

const DEPLOY_TYPE_CARDS: Array<{ tab: DeployTab; icon: string; titleKey: string; descriptionKey: string }> = [
  { tab: "overview", icon: "fa-bolt", titleKey: "overview.serverlessTitle", descriptionKey: "overview.serverlessDesc" },
  { tab: "dedicated", icon: "fa-server", titleKey: "overview.dedicatedTitle", descriptionKey: "overview.dedicatedDesc" },
  { tab: "batch", icon: "fa-layer-group", titleKey: "overview.batchTitle", descriptionKey: "overview.batchDesc" },
];

function formatEditedAt(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  const diff = Date.now() - d.getTime();
  const days = Math.floor(diff / (24 * 60 * 60 * 1000));
  if (days < 1) return i18n.t("deploy:editedAt.today");
  if (days === 1) return i18n.t("deploy:editedAt.oneDayAgo");
  return i18n.t("deploy:editedAt.daysAgo", { count: days });
}

function buildColumns(navigate: NavigateFunction): GridColDef<WorkflowSummary>[] {
  return [
    { field: "name", headerName: i18n.t("deploy:columns.name"), flex: 1, minWidth: 200,
      renderCell: ({ row }) => (
        <Button variant="link" className="h-auto p-0 text-sm" onClick={() => navigate(`/workflows/${encodeURIComponent(row.url_slug)}`)}>
          {row.name}
        </Button>
      ),
    },
    { field: "step_count", headerName: i18n.t("deploy:columns.steps"), width: 80 },
    { field: "input_count", headerName: i18n.t("deploy:columns.inputs"), width: 80 },
    { field: "updated_at", headerName: i18n.t("deploy:columns.edited"), width: 120,
      renderCell: ({ row }) => <span className="text-muted-foreground">{formatEditedAt(row.updated_at)}</span>,
    },
  ];
}

export function DeployOverviewPanel({ onNavigateTab }: { onNavigateTab: (tab: DeployTab) => void }) {
  const { t } = useTranslation("deploy");
  const navigate = useNavigate();
  const [keys, setKeys] = useState<{ id: string; key: string; label: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [workflows, setWorkflows] = useState<WorkflowSummary[]>([]);
  const [listTab, setListTab] = useState("deployed");

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [keyList, wfList] = await Promise.all([listDeployKeys(), listWorkflows()]);
      setKeys(keyList);
      setWorkflows(wfList);
    } catch { /* ignore */ } finally { setLoading(false); }
  }, []);

  useEffect(() => { startTransition(() => { void refresh(); }); }, [refresh]);

  async function onCreateKey() {
    try { const k = await createDeployKey(); await navigator.clipboard.writeText(k.key); toast.success(t("overview.keyCreated")); }
    catch (e) { toast.error(e instanceof Error ? e.message : t("overview.keyCreateFailed")); }
  }

  const columns = useMemo(() => buildColumns(navigate), [navigate]);

  return (
    <div className="flex flex-col gap-6">
      <div className="rounded-xl border border-white/[0.06] bg-[var(--surface-container)] p-6 shadow-none">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="flex size-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <i className="fas fa-bolt text-2xl" />
            </div>
            <div>
              <div className="text-3xl font-bold text-foreground">0</div>
              <div className="text-sm text-muted-foreground">{t("overview.successRuns")}</div>
            </div>
          </div>
          <span className="text-xs text-muted-foreground">{t("overview.hourlyUpdate")}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {DEPLOY_TYPE_CARDS.map((item) => (
          <div key={item.titleKey} role="button" tabIndex={0}
            className="cursor-pointer rounded-xl border border-white/[0.06] bg-[var(--surface-container)] p-4 shadow-none transition-all hover:border-white/[0.12] hover:bg-[var(--state-hover)]"
            onClick={() => onNavigateTab(item.tab)}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") onNavigateTab(item.tab); }}
          >
            <div className="flex items-start gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <i className={`far ${item.icon}`} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-foreground">{t(item.titleKey)}</div>
                <p className="mt-1 text-xs text-muted-foreground">{t(item.descriptionKey)}</p>
              </div>
              <i className="far fa-arrow-right shrink-0 mt-1 text-sm text-muted-foreground" aria-hidden />
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-[var(--surface-container)] p-4 shadow-none">
        <span className="text-sm text-muted-foreground">{t("overview.helpBanner")}</span>
        <Button variant="default" size="sm" className="gap-1.5" asChild>
          <Link to="/home"><svg class="inline-block text-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3l1.9 5.8a1 1 0 001.3.6l5.8-1.9-1.9 5.8a1 1 0 00.6 1.3l5.8 1.9-5.8 1.9a1 1 0 00-.6 1.3l1.9 5.8-5.8-1.9a1 1 0 00-1.3.6L12 21l-1.9-5.8a1 1 0 00-1.3-.6l-5.8 1.9 1.9-5.8a1 1 0 00-.6-1.3l-5.8-1.9 5.8-1.9a1 1 0 00.6-1.3L5.3 3l5.8 1.9a1 1 0 001.3-.6L12 3z"/></svg>{t("overview.askAgent")}</Link>
        </Button>
      </div>

      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <LineTabs
            active={listTab}
            onChange={(v) => setListTab(v as string)}
            variant="pill"
            tabs={[
              { id: "deployed", label: t("overview.deployed") },
              { id: "deployKeys", label: t("overview.deployKeys") },
            ]}
          />
          <Button variant="outline" size="sm" className="gap-1.5" onClick={() => void onCreateKey()}>
            <i className="far fa-plus text-xs" />{t("overview.generateKey")}
          </Button>
        </div>

        {listTab === "deployed" ? (
          loading ? (
            <div className="h-32 rounded-xl bg-[var(--surface-container)] animate-pulse" />
          ) : workflows.length === 0 ? (
            <EmptyState title={t("overview.noWorkflows")} description={t("overview.noWorkflowsDesc")}
              action={<Button size="sm" asChild><Link to="/workflows">{t("overview.createWorkflow")}</Link></Button>}
            />
          ) : (
            <div className="overflow-hidden rounded-xl border border-white/[0.06] bg-[var(--surface-container)] shadow-none">
              <DataGrid rows={workflows} columns={columns} getRowId={(r) => r.id} autoHeight hideFooter />
            </div>
          )
        ) : (
          <div className="rounded-xl border border-white/[0.06] bg-[var(--surface-container)] p-5 shadow-none">
            <p className="text-sm text-muted-foreground">{t("overview.noData")}</p>
          </div>
        )}
      </div>
    </div>
  );
}
