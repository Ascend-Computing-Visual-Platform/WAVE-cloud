import { useCallback, useEffect, useMemo, useRef, useState, startTransition } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Rocket, Trash2 } from "lucide-react";
import { deleteModel, listModels, presignModelDownload, uploadModelFile } from "@/api/models";
import { listDeploymentServices, type DeploymentCredential, type DeploymentService } from "@/api/deploy";
import type { ModelFileItem } from "@/types/api";
import { Input } from "@/components/ui/input";
import { M3Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { PageContainer, PageHeader } from "@/components/ui/layout";
import { type LineTabItem } from "@/components/ui/line-tabs";
import { OPEN_SOURCE_MODELS } from "./openSourceCatalog";
import { OpenSourceModelsSection } from "./OpenSourceModelsSection";
import { MyModelsEmptyState } from "./MyModelsEmptyState";
import {
  DeploymentCredentialsDialog,
  PublishDeploymentDialog,
} from "./DeploymentDialogs";
import { DeploymentServicesPanel } from "./DeploymentServicesPanel";
import { DeployCloudPanel } from "./DeployCloudPanel";

type TabId = "myModels" | "openSource" | "monitoring";

const SORT_OPTIONS = [
  { value: "newest", label: "Newest First" },
  { value: "oldest", label: "Oldest First" },
  { value: "name", label: "Name" },
] as const;

function formatDate(iso: string | null | undefined) {
  if (!iso) return { date: "--", time: "" };
  const d = new Date(iso);
  return {
    date: d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
    time: d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }),
  };
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success("Copied");
  } catch {
    toast.error("Copy failed");
  }
}

/* ── Model Card ── */
function ModelCard({
  item,
  onDownload,
  onDeploy,
  onDelete,
}: {
  item: ModelFileItem;
  onDownload: (id: string) => void;
  onDeploy: (item: ModelFileItem) => void;
  onDelete: (item: ModelFileItem) => void;
}) {
  const { t } = useTranslation("models");
  const { t: tc } = useTranslation("common");
  const { date } = formatDate(item.created_at);

  return (
    <article
      className="group flex flex-col rounded-xl border border-white/[0.06] bg-[var(--surface-container)] p-5 shadow-none transition-colors hover:border-white/[0.12]"
    >
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <i className="far fa-bolt text-base" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-semibold text-foreground">{item.filename}</h3>
          <div className="mt-1 flex items-center gap-1 text-[11px] text-muted-foreground">
            <span className="flex-none font-mono">ID:</span>
            <span className="max-w-[180px] overflow-hidden text-ellipsis whitespace-nowrap">
              {item.id}
            </span>
            <button
              type="button"
              className="flex size-4 flex-none items-center justify-center rounded text-[9px] transition-colors hover:text-foreground"
              aria-label={tc("copy")}
              title={tc("copy")}
              onClick={(e) => {
                e.stopPropagation();
                void copyText(item.id);
              }}
            >
              <i className="fal fa-copy" aria-hidden />
            </button>
          </div>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
        <span>{item.size_bytes ? formatBytes(item.size_bytes) : "Custom"}</span>
        <span>{date}</span>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={(e) => {
            e.stopPropagation();
            onDownload(item.id);
          }}
        >
          <i className="far fa-download mr-1.5 text-xs" aria-hidden />
          {t("download")}
        </Button>
        <Button
          type="button"
          size="sm"
          onClick={(e) => {
            e.stopPropagation();
            onDeploy(item);
          }}
        >
          <Rocket className="mr-1.5 size-4" aria-hidden />
          {t("deploy")}
        </Button>
      </div>

      <Button
        type="button"
        variant="ghost"
        size="xs"
        className="mt-2 w-full gap-1.5 text-destructive hover:bg-destructive/10"
        onClick={(e) => {
          e.stopPropagation();
          onDelete(item);
        }}
      >
        <Trash2 className="size-3.5" aria-hidden />
        删除
      </Button>
    </article>
  );
}

export function ModelsPage() {
  const { t } = useTranslation("models");
  const { t: tc } = useTranslation("common");

  const [tab, setTab] = useState<TabId>("myModels");
  const [items, setItems] = useState<ModelFileItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [uploading, setUploading] = useState(false);
  const [services, setServices] = useState<DeploymentService[]>([]);
  const [servicesLoading, setServicesLoading] = useState(false);
  const [publishTarget, setPublishTarget] = useState<ModelFileItem | null>(null);
  const [credential, setCredential] = useState<DeploymentCredential | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ModelFileItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState("newest");

  const tabItems: ReadonlyArray<LineTabItem<TabId>> = useMemo(
    () => [
      { id: "myModels" as const, label: t("fineTuned"), count: items.length },
      { id: "openSource" as const, label: t("universe"), count: OPEN_SOURCE_MODELS.length },
      { id: "monitoring" as const, label: "在线服务", count: services.length },
    ],
    [t, items.length, services.length],
  );

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(undefined);
    try {
      setItems(await listModels());
    } catch (e) {
      setError(e instanceof Error ? e.message : t("loadFailed"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  const refreshServices = useCallback(async () => {
    setServicesLoading(true);
    try {
      setServices(await listDeploymentServices());
    } catch (e) {
      setError(e instanceof Error ? e.message : "加载在线服务失败");
    } finally {
      setServicesLoading(false);
    }
  }, []);

  useEffect(() => {
    startTransition(() => {
      void refresh();
      void refreshServices();
    });
  }, [refresh, refreshServices]);

  async function handleUpload(file: File) {
    setUploading(true);
    setError(undefined);
    try {
      await uploadModelFile(file);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("uploadFailed"));
    } finally {
      setUploading(false);
    }
  }

  async function handleDownload(id: string) {
    try {
      const { url } = await presignModelDownload(id);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (e) {
      setError(e instanceof Error ? e.message : t("downloadLinkFailed"));
    }
  }

  async function handleDelete(item: ModelFileItem) {
    setDeleting(true);
    try {
      await deleteModel(item.id);
      toast.success(`已删除模型「${item.filename}」`);
      setDeleteTarget(null);
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("deleteFailed"));
    } finally {
      setDeleting(false);
    }
  }

  function triggerUpload() {
    fileInputRef.current?.click();
  }

  const filtered = useMemo(() => {
    const result = [...items];
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      return result.filter(
        (m) => m.filename.toLowerCase().includes(q) || m.id.toLowerCase().includes(q),
      );
    }
    if (sortBy === "newest") {
      result.sort(
        (a, b) => new Date(b.created_at ?? 0).getTime() - new Date(a.created_at ?? 0).getTime(),
      );
    } else if (sortBy === "oldest") {
      result.sort(
        (a, b) => new Date(a.created_at ?? 0).getTime() - new Date(b.created_at ?? 0).getTime(),
      );
    } else if (sortBy === "name") {
      result.sort((a, b) => a.filename.localeCompare(b.filename));
    }
    return result;
  }, [items, searchQuery, sortBy]);

  return (
    <PageContainer>
      <PageHeader
        title={t("title")}
        description={t("subtitle")}
        tabs={tabItems}
        activeTab={tab}
        onTabChange={(id) => setTab(id as TabId)}
      />

      {error ? (
        <div className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </div>
      ) : null}

      {tab === "myModels" ? (
        <>
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            disabled={uploading}
            accept=".pt,.pth,.onnx,.ckpt,.bin,.safetensors"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleUpload(file);
              e.target.value = "";
            }}
          />

          {loading ? (
            <p className="py-12 text-center text-sm text-muted-foreground">{tc("loading")}</p>
          ) : filtered.length === 0 && !searchQuery.trim() ? (
            <MyModelsEmptyState onUpload={triggerUpload} uploading={uploading} />
          ) : (
            <section>
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-base font-semibold text-foreground">{t("fineTuned")}</h2>
                <span className="text-xs text-muted-foreground">{filtered.length} models</span>
              </div>

              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <Input
                  type="search"
                  placeholder={t("searchModels")}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  size="sm"
                  className="w-56"
                />
                <div className="flex items-center gap-2">
                  <M3Select
                    value={sortBy}
                    onValueChange={setSortBy}
                    prefix={<span className="text-xs text-muted-foreground">{t("sortBy")}</span>}
                    triggerClassName="h-8 text-xs"
                    options={SORT_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={uploading}
                    onClick={triggerUpload}
                  >
                    <i className="far fa-upload mr-1.5 text-xs" aria-hidden />
                    {uploading ? t("uploading") : t("uploadWeights")}
                  </Button>
                </div>
              </div>

              {filtered.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-white/[0.08] bg-[var(--surface-container)]/40 px-6 py-12 text-center">
                  <span className="flex size-12 items-center justify-center rounded-full bg-primary/10">
                    <i className="far fa-search text-xl text-primary/60" aria-hidden />
                  </span>
                  <p className="text-sm font-medium text-foreground">{t("openSource.noMatch")}</p>
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {filtered.map((item) => (
                    <ModelCard
                      key={item.id}
                      item={item}
                      onDownload={(id) => { void handleDownload(id); }}
                      onDeploy={setPublishTarget}
                      onDelete={setDeleteTarget}
                    />
                  ))}
                </div>
              )}
            </section>
          )}
        </>
      ) : tab === "openSource" ? (
        <OpenSourceModelsSection showHeading={false} />
      ) : (
        <>
          <DeploymentServicesPanel
            services={services}
            loading={servicesLoading}
            onRefresh={refreshServices}
            onCredential={setCredential}
          />
          <div className="mt-6">
            <DeployCloudPanel />
          </div>
        </>
      )}
      <PublishDeploymentDialog
        key={publishTarget?.id ?? "closed"}
        model={publishTarget}
        onOpenChange={(open) => { if (!open) setPublishTarget(null); }}
        onCreated={(created) => {
          setCredential(created);
          void refreshServices();
          setTab("monitoring");
        }}
      />
      <DeploymentCredentialsDialog
        credential={credential}
        onOpenChange={(open) => { if (!open) setCredential(null); }}
      />

      <AlertDialog open={deleteTarget !== null} onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>删除模型</AlertDialogTitle>
            <AlertDialogDescription>
              确定要删除模型「{deleteTarget?.filename ?? ""}」吗？此操作无法撤销。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>取消</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={deleting}
              onClick={(e) => {
                e.preventDefault();
                if (deleteTarget) void handleDelete(deleteTarget);
              }}
            >
              {deleting ? "正在删除…" : "删除"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageContainer>
  );
}
