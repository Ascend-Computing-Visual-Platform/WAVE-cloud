import { useCallback, useEffect, useMemo, useRef, useState, startTransition } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Rocket } from "lucide-react";
import { listModels, presignModelDownload, uploadModelFile } from "@/api/models";
import { listDeploymentServices, type DeploymentCredential, type DeploymentService } from "@/api/deploy";
import type { ModelFileItem } from "@/types/api";
import { Input } from "@/components/ui/input";
import { M3Select } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ScrollAreaFill } from "@/components/ui/scroll-area";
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

      <ScrollAreaFill className="min-h-0 flex-1">
        <div className="px-4 pb-8 pt-4 sm:px-6 sm:pb-6 md:px-8 md:pb-8 lg:px-10 lg:pb-10 xl:px-12 xl:pb-12">
          {error ? (
            <div className="mb-4 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
              {error}
            </div>
          ) : null}

          {tab === "myModels" ? (
            <div className="flex flex-col gap-8">
              {!loading && filtered.length === 0 ? (
                <MyModelsEmptyState onUpload={triggerUpload} uploading={uploading} />
              ) : null}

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
              ) : filtered.length > 0 ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Input
                      type="search"
                      placeholder={t("searchModels")}
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      size="sm"
                      className="w-56"
                    />
                    <M3Select
                      value={sortBy}
                      onValueChange={setSortBy}
                      prefix={<span className="text-xs text-muted-foreground">{t("sortBy")}</span>}
                      triggerClassName="h-8 text-xs"
                      options={SORT_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
                    />
                  </div>

                  <div className="rounded-xl border border-white/[0.06] bg-[var(--surface-container)]">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-0 px-1" />
                          <TableHead>{t("columns.name")}</TableHead>
                          <TableHead>{t("columns.updated")}</TableHead>
                          <TableHead>{t("columns.metrics")}</TableHead>
                          <TableHead>{t("columns.type")}</TableHead>
                          <TableHead>{t("columns.version")}</TableHead>
                          <TableHead className="w-0">{t("columns.license")}</TableHead>
                          <TableHead className="w-0 whitespace-nowrap" />
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {filtered.map((item) => {
                          const { date, time } = formatDate(item.created_at);
                          return (
                            <TableRow
                              key={item.id}
                              className="group/modelrow cursor-pointer"
                              onClick={() => void handleDownload(item.id)}
                            >
                              <TableCell className="w-8 px-1 py-2">
                                <div className="flex items-center justify-center">
                                  <i className="far fa-bolt text-base text-muted-foreground" aria-hidden />
                                </div>
                              </TableCell>
                              <TableCell className="py-3">
                                <div className="flex items-center gap-1">
                                  <span className="truncate font-medium text-foreground">{item.filename}</span>
                                </div>
                                <div className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground">
                                  <span className="flex-none font-mono">ID:</span>
                                  <span className="max-w-[260px] overflow-hidden text-ellipsis whitespace-nowrap">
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
                              </TableCell>
                              <TableCell className="py-2">
                                <div className="flex items-center gap-3">
                                  <div className="flex size-5 flex-none items-center justify-center rounded border border-green-600 text-[10px] text-green-600 dark:border-green-400 dark:text-green-400">
                                    <i className="fas fa-check fa-fw" aria-hidden />
                                  </div>
                                  <div className="flex flex-col">
                                    <span className="text-xs text-muted-foreground">{date}</span>
                                    {time ? (
                                      <span className="text-[11px] text-muted-foreground/70">{time}</span>
                                    ) : null}
                                  </div>
                                </div>
                              </TableCell>
                              <TableCell className="py-2">
                                <span className="text-xs text-muted-foreground">--</span>
                              </TableCell>
                              <TableCell className="py-2">
                                <span className="text-xs text-muted-foreground">
                                  {item.size_bytes ? formatBytes(item.size_bytes) : "Custom"}
                                </span>
                              </TableCell>
                              <TableCell className="py-2">
                                <span className="text-xs italic text-muted-foreground">{t("trainedOnDataset")}</span>
                              </TableCell>
                              <TableCell className="w-16 py-2" />
                              <TableCell className="w-0 whitespace-nowrap py-2">
                                <button
                                  type="button"
                                  className="flex size-8 items-center justify-center rounded border border-[var(--outline-variant)] bg-card text-muted-foreground transition-colors hover:border-foreground/30 hover:bg-muted hover:text-foreground"
                                  aria-label={t("deploy")}
                                  title={t("deploy")}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setPublishTarget(item);
                                  }}
                                >
                                  <Rocket className="size-4" aria-hidden />
                                </button>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                </>
              ) : null}
            </div>
          ) : tab === "openSource" ? (
            <OpenSourceModelsSection showHeading={false} />
          ) : (
            <DeploymentServicesPanel
              services={services}
              loading={servicesLoading}
              onRefresh={refreshServices}
              onCredential={setCredential}
            />
          )}
        </div>
      </ScrollAreaFill>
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
    </PageContainer>
  );
}
