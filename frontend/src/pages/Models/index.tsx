import { useCallback, useEffect, useMemo, useRef, useState, startTransition } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { listModels, presignModelDownload, uploadModelFile } from "@/api/models";
import type { ModelFileItem } from "@/types/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { M3Select } from "@/components/ui/select";
import { LineTabs } from "@/components/ui/line-tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ScrollAreaFill } from "@/components/ui/scroll-area";
import { OPEN_SOURCE_MODELS } from "./openSourceCatalog";
import { OpenSourceModelsSection } from "./OpenSourceModelsSection";

type TabId = "fineTuned" | "universe";

const SORT_OPTIONS = [
  { value: "newest", label: "Newest First" },
  { value: "oldest", label: "Oldest First" },
  { value: "name", label: "Name" },
] as const;

const MODEL_TYPE_OPTIONS = [
  { value: "all", label: "All" },
  { value: "instant", label: "Roboflow Instant" },
  { value: "custom", label: "Custom" },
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
  const navigate = useNavigate();

  const [tab, setTab] = useState<TabId>("fineTuned");
  const [items, setItems] = useState<ModelFileItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [uploading, setUploading] = useState(false);
  const [dismissAlert, setDismissAlert] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [sortBy, setSortBy] = useState("newest");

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

  useEffect(() => {
    startTransition(() => {
      void refresh();
    });
  }, [refresh]);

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
    <div className="flex h-full min-h-0 w-full flex-1 flex-col">
      {/* Sticky header */}
      <div className="sticky top-0 z-[110] flex w-full flex-col bg-card pt-6 sm:pt-7">
        <div className="mx-auto flex w-full max-w-screen-2xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 sm:px-6 md:px-8 lg:px-10 xl:px-12">
          <div className="flex flex-row items-center gap-2">
            <div className="flex h-9 flex-row items-center gap-3">
              <i className="fal fa-chart-network text-xl text-muted-foreground" aria-hidden />
              <h1 className="text-xl font-medium text-primary md:text-2xl">{t("title")}</h1>
            </div>
          </div>
          <div>
            <Button
              type="button"
              variant="default"
              size="sm"
              className="gap-2"
              onClick={() => navigate("/projects")}
            >
              <i className="far fa-bolt" aria-hidden />
              {t("trainModel")}
              <i className="fas fa-chevron-down scale-75 opacity-75" aria-hidden />
            </Button>
          </div>
        </div>

        <div className="border-b border-border">
          <div className="mx-auto w-full max-w-screen-2xl px-4 pt-3.5 sm:px-6 md:px-8 lg:px-10 xl:px-12">
            <LineTabs<TabId>
              tabs={[
                { id: "fineTuned", label: t("fineTuned"), count: items.length },
                { id: "universe", label: t("universe"), count: OPEN_SOURCE_MODELS.length },
              ]}
              active={tab}
              onChange={setTab}
              variant="underline"
            />
          </div>
        </div>
      </div>

      {/* Content */}
      <ScrollAreaFill className="min-h-0 flex-1">
        <div className="mx-auto flex w-full max-w-screen-2xl flex-col gap-4 px-4 pb-4 pt-2 sm:px-6 sm:pb-6 md:px-8 md:pb-8 lg:px-10 lg:pb-10 xl:px-12 xl:pb-12">
          {error ? (
            <div className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
              {error}
            </div>
          ) : null}

          {tab === "fineTuned" ? (
            <>
              {/* NAS alert */}
              {!dismissAlert ? (
                <div className="group/alert relative flex flex-wrap items-center gap-3 rounded-lg border border-blue-200 bg-blue-50/50 px-4 py-3 text-sm dark:border-blue-900 dark:bg-blue-950/20">
                  <button
                    type="button"
                    className="absolute -right-2 -top-2 flex size-5 items-center justify-center rounded-full border border-destructive bg-card opacity-0 ring-1 ring-white/50 transition-opacity group-hover/alert:opacity-100"
                    aria-label={tc("close")}
                    title={tc("close")}
                    onClick={() => setDismissAlert(true)}
                  >
                    <i className="fas fa-xmark text-[10px]" aria-hidden />
                  </button>
                  <i className="fas fa-wand-magic-sparkles text-blue-600 dark:text-blue-400" aria-hidden />
                  <span className="flex-1 text-blue-800 dark:text-blue-200">{t("nasTip")}</span>
                  <Button
                    type="button"
                    variant="default"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={() => toast.info(tc("comingSoonDescription"))}
                  >
                    {tc("upgrade")}
                  </Button>
                </div>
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

              {/* Filters */}
              {items.length > 0 || searchQuery ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      type="search"
                      placeholder={t("searchModels")}
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      size="sm"
                      className="w-56"
                    />
                    <M3Select
                      value={typeFilter}
                      onValueChange={setTypeFilter}
                      prefix={<span className="text-xs text-muted-foreground">{t("modelType")}</span>}
                      triggerClassName="h-8 text-xs"
                      options={MODEL_TYPE_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
                    />
                  </div>
                  <M3Select
                    value={sortBy}
                    onValueChange={setSortBy}
                    prefix={<span className="text-xs text-muted-foreground">{t("sortBy")}</span>}
                    triggerClassName="h-8 text-xs"
                    options={SORT_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
                  />
                </div>
              ) : null}

              {/* Table / empty / loading */}
              {loading ? (
                <p className="py-12 text-center text-sm text-muted-foreground">{tc("loading")}</p>
              ) : filtered.length > 0 ? (
                <div className="rounded-lg border border-[var(--outline-variant)]">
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
                            onClick={() => handleDownload(item.id)}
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
                                <div className="flex size-5 flex-none items-center justify-center rounded border border-green-600 text-[10px] text-green-600">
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
                                  toast.info(tc("comingSoonDescription"));
                                }}
                              >
                                <i className="far fa-rocket-launch" aria-hidden />
                              </button>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                /* Empty state */
                <div className="flex flex-col items-center gap-6 rounded-[var(--radius-md)] border border-primary/20 px-8 py-12 text-center md:py-20">
                  <div className="flex size-20 items-center justify-center rounded-[var(--radius-md)] border border-dashed border-primary/40 bg-background/50">
                    <i className="far fa-cubes text-3xl text-primary" aria-hidden />
                  </div>
                  <div className="flex flex-col gap-2">
                    <h3 className="text-xl font-semibold text-foreground md:text-2xl">{t("empty.title")}</h3>
                    <p className="mx-auto max-w-sm text-xs text-muted-foreground md:text-sm">
                      {t("empty.description")}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2">
                    <Button size="sm" className="gap-2" asChild>
                      <Link to="/projects">
                        <i className="far fa-plus text-xs" aria-hidden />
                        {t("empty.createProject")}
                      </Link>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="gap-2"
                      disabled={uploading}
                      onClick={triggerUpload}
                    >
                      <i className="far fa-upload text-xs" aria-hidden />
                      {uploading ? t("uploading") : t("uploadWeights")}
                    </Button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <OpenSourceModelsSection showHeading={false} />
          )}
        </div>
      </ScrollAreaFill>
    </div>
  );
}
