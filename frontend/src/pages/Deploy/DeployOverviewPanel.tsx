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
import type { DeployTab } from "./deployConfig";

const DEPLOY_TYPE_CARDS: Array<{
  tab: DeployTab;
  icon: string;
  titleKey: string;
  descriptionKey: string;
}> = [
  {
    tab: "overview",
    icon: "fa-bolt",
    titleKey: "overview.serverlessTitle",
    descriptionKey: "overview.serverlessDesc",
  },
  {
    tab: "dedicated",
    icon: "fa-server",
    titleKey: "overview.dedicatedTitle",
    descriptionKey: "overview.dedicatedDesc",
  },
  {
    tab: "batch",
    icon: "fa-layer-group",
    titleKey: "overview.batchTitle",
    descriptionKey: "overview.batchDesc",
  },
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

function buildDeployWorkflowColumns(
  navigate: NavigateFunction,
): GridColDef<WorkflowSummary>[] {
  return [
    {
      field: "name",
      headerName: i18n.t("deploy:columns.name"),
      flex: 1,
      minWidth: 200,
      renderCell: ({ row }) => (
        <Button
          type="button"
          variant="link"
          size="sm"
          className="group flex h-auto min-w-0 items-center justify-start gap-3 p-0 font-normal"
          onClick={(e) => {
            e.stopPropagation();
            void navigate(`/workflows/${row.url_slug}`);
          }}
        >
          <i className="far fa-network-wired shrink-0 text-muted-foreground" aria-hidden />
          <span className="truncate font-medium text-foreground group-hover:underline">
            {row.name}
          </span>
        </Button>
      ),
    },
    {
      field: "updated_at",
      headerName: i18n.t("deploy:columns.editedAt"),
      width: 128,
      valueFormatter: (v) => formatEditedAt(v as string | null),
    },
    {
      field: "id",
      headerName: "",
      type: "actions",
      width: 80,
      sortable: false,
      renderCell: ({ row }) => (
        <Button
          size="icon-sm"
          variant="tonal"
          aria-label={i18n.t("deploy:overview.deployAction")}
          onClick={(e) => {
            e.stopPropagation();
            void navigate(`/workflows/${row.url_slug}`);
          }}
        >
          <i className="far fa-rocket" aria-hidden />
        </Button>
      ),
    },
  ];
}

export function DeployOverviewPanel({ onNavigateTab }: { onNavigateTab: (tab: DeployTab) => void }) {
  const { t } = useTranslation("deploy");
  const { t: tc } = useTranslation("common");
  const navigate = useNavigate();
  const [listTab, setListTab] = useState<"deployed" | "pending">("pending");
  const [workflows, setWorkflows] = useState<WorkflowSummary[]>([]);
  const [keyCount, setKeyCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const workflowColumns = useMemo(
    () => buildDeployWorkflowColumns(navigate),
    [navigate],
  );

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const [wfs, keys] = await Promise.all([listWorkflows(), listDeployKeys()]);
      setWorkflows(wfs);
      setKeyCount(keys.length);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("overview.loadFailed"));
      setWorkflows([]);
      setKeyCount(0);
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    startTransition(() => {
      void loadOverview();
    });
  }, [loadOverview]);

  async function onCreateKey() {
    try {
      const k = await createDeployKey();
      await navigator.clipboard.writeText(k.key);
      toast.success(t("overview.keyCreated"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("overview.keyCreateFailed"));
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="rounded-xl border border-white/[0.06] bg-[var(--surface-container)] shadow-none overflow-hidden">
        <div className="relative flex flex-col">
          <div className="absolute right-4 top-4 flex items-center gap-2 text-xs text-muted-foreground">
            <span>{t("overview.hourlyUpdate")}</span>
            <i className="far fa-circle-info" aria-hidden />
          </div>
          <div className="flex flex-col items-center gap-3 pb-6 pt-14">
            <div className="flex items-center gap-2">
              <div className="flex h-12 min-w-12 items-center justify-center rounded-md bg-primary/10 px-3 text-4xl font-bold text-primary">
                0
              </div>
              <div className="flex h-12 min-w-12 items-center justify-center rounded-md bg-primary/10 px-3 text-primary">
                <i className="fas fa-bolt text-3xl" aria-hidden />
              </div>
            </div>
            <span className="text-base text-muted-foreground">{t("overview.successRuns")}</span>
          </div>
          <div className="flex h-28 items-center justify-center bg-muted/30 p-4">
            <span className="text-xs text-muted-foreground">{t("overview.noData")}</span>
          </div>
        </div>
      </div>

      <div className="deploy-help-banner rounded-xl border border-white/[0.06] p-5 shadow-none relative overflow-hidden">
        <div className="flex flex-wrap items-center justify-center gap-3 sm:justify-between">
          <span className="text-sm font-medium text-muted-foreground">
            {t("overview.helpBanner")}
          </span>
          <Button variant="default" size="sm" className="gap-2" asChild>
            <Link to="/home">
              <i className="far fa-sparkles text-xs" aria-hidden />
              {t("overview.askAgent")}
            </Link>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {DEPLOY_TYPE_CARDS.map((item) => (
          <Button
            key={item.titleKey}
            type="button"
            variant="ghost"
            className="h-auto w-full items-center justify-start gap-3 rounded-xl p-3 text-left"
            onClick={() => onNavigateTab(item.tab)}
          >
            <div className="flex size-10 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
              <i className={`far ${item.icon}`} aria-hidden />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium text-foreground">{t(item.titleKey)}</div>
              <p className="text-xs text-muted-foreground">{t(item.descriptionKey)}</p>
            </div>
            <i className="far fa-arrow-right shrink-0 text-sm text-muted-foreground" aria-hidden />
          </Button>
        ))}
      </div>

      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex bg-muted/30 rounded-full p-0.5" role="tablist">
            <Button
              type="button"
              role="tab"
              variant={listTab === "deployed" ? "tonal" : "ghost"}
              size="sm"
              aria-selected={listTab === "deployed"}
              className="gap-2 rounded-full px-4"
              onClick={() => setListTab("deployed")}
            >
              <i className="far fa-rocket" aria-hidden />
              {t("overview.deployed")}
            </Button>
            <Button
              type="button"
              role="tab"
              variant={listTab === "pending" ? "tonal" : "ghost"}
              size="sm"
              aria-selected={listTab === "pending"}
              className="gap-2 rounded-full px-4"
              onClick={() => setListTab("pending")}
            >
              <i className="far fa-pause" aria-hidden />
              {t("overview.notDeployed")}
            </Button>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="tonal" size="sm" className="gap-2" asChild>
              <a href="https://docs.roboflow.com" target="_blank" rel="noopener noreferrer">
                <i className="far fa-book text-xs" aria-hidden />
                {tc("docs")}
              </a>
            </Button>
            <Button variant="tonal" size="sm" className="gap-2" onClick={() => void onCreateKey()}>
              API Key{keyCount > 0 ? ` (${keyCount})` : ""}
              <i className="far fa-copy text-xs" aria-hidden />
            </Button>
            <Button size="icon-sm" variant="tonal" aria-label={t("overview.newDeploy")} onClick={() => { void navigate("/workflows"); }}>
              <i className="far fa-plus" aria-hidden />
            </Button>
          </div>
        </div>

        {listTab === "pending" ? (
          loading ? (
            <p className="py-12 text-center text-sm text-muted-foreground">{tc("loading")}</p>
          ) : workflows.length === 0 ? (
            <EmptyState
              title={t("overview.noWorkflows")}
              description={t("overview.noWorkflowsDesc")}
              action={
                <Button size="sm" className="gap-2" asChild>
                  <Link to="/workflows">
                    <i className="far fa-plus" aria-hidden />
                    {t("overview.createWorkflow")}
                  </Link>
                </Button>
              }
            />
          ) : (
            <DataGrid
              rows={workflows}
              columns={workflowColumns}
              getRowId={(row) => row.id}
              autoHeight
              hideFooter
            />
          )
        ) : (
          <EmptyState
            title={t("overview.noDeployedProjects")}
            description={t("overview.noDeployedDesc")}
          />
        )}
      </div>
    </div>
  );
}
