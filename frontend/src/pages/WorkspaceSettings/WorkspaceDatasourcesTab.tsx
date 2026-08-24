import { useCallback, useEffect, useState, startTransition } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  createWorkspaceDataSource,
  deleteWorkspaceDataSource,
  listWorkspaceDataSources,
  syncWorkspaceDataSource,
} from "@/api/workspaces";
import type { WorkspaceDataSource } from "@/api/workspaces";
import { getActiveWorkspaceId } from "@/components/shell/workspaceActiveStorage";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  M3DialogBody,
  M3DialogFooter,
  M3DialogFrame,
  M3DialogHeader,
} from "@/components/dialogs/M3DialogShell";
import { settingsPageClass } from "./planBillingConstants";

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString("zh-CN", {
    month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
  });
}

export function WorkspaceDatasourcesTab() {
  const { t } = useTranslation("workspace");
  const { t: tc } = useTranslation("common");
  const wsSlug = getActiveWorkspaceId();

  const [loading, setLoading] = useState(true);
  const [sources, setSources] = useState<WorkspaceDataSource[]>([]);
  const [addOpen, setAddOpen] = useState(false);
  const [addName, setAddName] = useState("");
  const [addProvider, setAddProvider] = useState("");
  const [addBusy, setAddBusy] = useState(false);

  const fetchData = useCallback(async () => {
    if (!wsSlug) return;
    setLoading(true);
    try {
      const list = await listWorkspaceDataSources(wsSlug);
      setSources(list);
    } catch {
      setSources([]);
    } finally {
      setLoading(false);
    }
  }, [wsSlug]);

  useEffect(() => {
    if (!wsSlug) return;
    startTransition(() => {
      void fetchData();
    });
  }, [wsSlug, fetchData]);

  async function onSync(src: WorkspaceDataSource) {
    if (!wsSlug) return;
    try {
      const updated = await syncWorkspaceDataSource(wsSlug, src.id);
      setSources((prev) => prev.map((s) => (s.id === src.id ? updated : s)));
      toast.success(t("datasourcesSynced"));
    } catch {
      toast.error(t("datasourcesSyncFailed"));
    }
  }

  async function onDelete(src: WorkspaceDataSource) {
    if (!wsSlug) return;
    if (!confirm(t("datasourcesDeleteConfirm", { name: src.name }))) return;
    try {
      await deleteWorkspaceDataSource(wsSlug, src.id);
      setSources((prev) => prev.filter((s) => s.id !== src.id));
      toast.success(t("datasourcesDeleted"));
    } catch {
      toast.error(t("datasourcesDeleteFailed"));
    }
  }

  async function onAddSubmit() {
    if (!wsSlug) return;
    const name = addName.trim();
    if (!name) {
      toast.error(t("datasourcesNameRequired"));
      return;
    }
    setAddBusy(true);
    try {
      const created = await createWorkspaceDataSource(wsSlug, {
        name,
        provider: addProvider.trim() || "custom",
      });
      setSources((prev) => [created, ...prev]);
      setAddOpen(false);
      setAddName("");
      setAddProvider("");
      toast.success(t("datasourcesCreated"));
    } catch {
      toast.error(t("datasourcesCreateFailed"));
    } finally {
      setAddBusy(false);
    }
  }

  if (!wsSlug) {
    return (
      <div className={settingsPageClass}>
        <EmptyState title={t("noWorkspaceSelected")} description={t("noWorkspaceSelectedDesc")} />
      </div>
    );
  }

  return (
    <div className={settingsPageClass}>
      <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
        <Button type="button" variant="outline" size="sm" className="gap-1.5 shrink-0" onClick={() => setAddOpen(true)}>
          <i className="far fa-plus" aria-hidden />
          {t("datasourcesAdd")}
        </Button>
      </div>
      {loading ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : sources.length === 0 ? (
        <EmptyState title={t("datasourcesEmpty")} description={t("datasourcesEmptyDesc")} />
      ) : (
        <div className="overflow-hidden rounded-xl border border-white/[0.06] bg-[var(--surface-container)] shadow-none">
            <Table>
              <TableHeader className="bg-[var(--surface-container-high)]">
                <TableRow>
                  <TableHead className="min-w-40">{tc("name")}</TableHead>
                  <TableHead className="min-w-36">{t("datasourcesProvider")}</TableHead>
                  <TableHead className="min-w-24">{t("datasourcesStatus")}</TableHead>
                  <TableHead className="min-w-44">{t("datasourcesLastSync")}</TableHead>
                  <TableHead className="min-w-20">{t("datasourcesDatasetCount")}</TableHead>
                  <TableHead className="w-1" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {sources.map((src) => (
                  <TableRow key={src.id}>
                    <TableCell className="font-medium text-foreground">{src.name}</TableCell>
                    <TableCell className="text-muted-foreground">
                      <span className="inline-flex items-center gap-1.5">
                        <i className="far fa-cloud text-xs" aria-hidden />
                        {src.provider}
                      </span>
                    </TableCell>
                    <TableCell>
                      <span className="inline-flex items-center gap-1.5">
                        <span className={`inline-block h-2 w-2 rounded-full ${
                          src.status === "connected" ? "bg-emerald-500"
                          : src.status === "error" ? "bg-destructive"
                          : "bg-amber-400"
                        }`} />
                        <Chip color={src.status === "pending" ? "muted" : "accent"} className="text-[11px] capitalize">
                          {t(`datasourcesStatus_${src.status}`)}
                        </Chip>
                      </span>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {src.last_sync_at ? formatDate(src.last_sync_at) : "—"}
                    </TableCell>
                    <TableCell className="font-mono text-foreground">{src.dataset_count}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-0.5">
                        <Button type="button" variant="ghost" size="icon-sm" title={t("datasourcesSyncNow")} aria-label={t("datasourcesSyncNow")} onClick={() => void onSync(src)}>
                          <i className="far fa-arrows-rotate" aria-hidden />
                        </Button>
                        <Button type="button" variant="ghost" size="icon-sm" title={t("datasourcesConfigure")} aria-label={t("datasourcesConfigure")}>
                          <i className="far fa-gear" aria-hidden />
                        </Button>
                        <Button type="button" variant="ghost" size="icon-sm" title={tc("delete")} aria-label={tc("delete")} onClick={() => void onDelete(src)}>
                          <i className="far fa-trash" aria-hidden />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

      <M3DialogFrame open={addOpen} onOpenChange={setAddOpen} maxWidthClass="sm:max-w-md">
        <M3DialogHeader
          title={t("datasourcesAddTitle")}
          onClose={() => setAddOpen(false)}
          closeLabel={t("datasourcesAddCancel")}
        />
        <M3DialogBody>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium text-foreground">{t("datasourcesAddName")}</span>
              <Input
                value={addName}
                onChange={(e) => setAddName(e.target.value)}
                placeholder={t("datasourcesAddNamePlaceholder")}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium text-foreground">{t("datasourcesAddProvider")}</span>
              <Input
                value={addProvider}
                onChange={(e) => setAddProvider(e.target.value)}
                placeholder={t("datasourcesAddProviderPlaceholder")}
              />
            </div>
          </div>
        </M3DialogBody>
        <M3DialogFooter
          cancelLabel={t("datasourcesAddCancel")}
          confirmLabel={t("datasourcesAddSubmit")}
          onCancel={() => setAddOpen(false)}
          onConfirm={() => void onAddSubmit()}
          confirmDisabled={addBusy}
          confirmBusy={addBusy}
        />
      </M3DialogFrame>
    </div>
  );
}
