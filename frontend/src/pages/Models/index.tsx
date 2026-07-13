import { useCallback, useEffect, useMemo, useRef, useState, startTransition } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { listModels, presignModelDownload, uploadModelFile } from "@/api/models";
import type { ModelFileItem } from "@/types/api";
import { Input } from "@/components/ui/input";
import { M3Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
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
import { MyModelsEmptyState } from "./MyModelsEmptyState";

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
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [searchQuery, setSearchQuery] = useState("");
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
    <div className="mx-auto flex h-full min-h-0 w-full max-w-7xl flex-1 flex-col gap-8 px-4 py-6 md:px-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">{t("title")}</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{t("subtitle")}</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="pt-2">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: "myModels" as const, label: t("fineTuned"), count: items.length },
              { id: "openSource" as const, label: t("universe"), count: OPEN_SOURCE_MODELS.length },
              { id: "monitoring" as const, label: t("monitoring") },
            ] as { id: TabId; label: string; count?: number }[]
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={cn(
                  "inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-colors",
                  active
                    ? "bg-primary text-primary-foreground"
                    : "bg-[var(--surface-container)] text-muted-foreground hover:bg-[var(--state-hover)] hover:text-foreground",
                )}
              >
                {item.label}
                {item.count !== undefined && (
                  <span className={cn(
                    "rounded-full px-1.5 py-0.5 text-[10px] font-medium",
                    active ? "bg-primary-foreground/20 text-primary-foreground" : "bg-[var(--surface-container-highest)] text-muted-foreground",
                  )}>
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Content */}
      <ScrollAreaFill className="min-h-0 flex-1">
        <div className="px-4 pb-8 pt-4 sm:px-6 sm:pb-6 md:px-8 md:pb-8 lg:px-10 lg:pb-10 xl:px-12 xl:pb-12">
          {error ? (
            <div className="mb-4 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
              {error}
            </div>
          ) : null}

          {tab === "myModels" ? (
            <div className="flex flex-col gap-8">
              {/* Empty state */}
              {!loading && filtered.length === 0 ? (
                <MyModelsEmptyState onUpload={triggerUpload} uploading={uploading} />
              ) : null}

              {/* Hidden file input */}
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

              {/* Filters + Table */}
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
                </>
              ) : null}
            </div>
          ) : tab === "openSource" ? (
            <OpenSourceModelsSection showHeading={false} />
          ) : (
            <div className="flex flex-col items-center gap-4 py-20">
              <i className="far fa-chart-line text-4xl text-muted-foreground" aria-hidden />
              <p className="text-sm text-muted-foreground">{tc("comingSoonDescription")}</p>
            </div>
          )}
        </div>
      </ScrollAreaFill>
    </div>
  );
}
