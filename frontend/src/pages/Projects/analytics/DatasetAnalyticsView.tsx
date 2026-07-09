import { type ChangeEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { cn } from "@/lib/utils";
import type { DatasetAnalyticsResponse } from "@/api/datasets";
import { batchPresignImages } from "@/api/datasets";
import type { HeatmapChartRow } from "@/components/ui/charts";
import { BarChart, HeatmapChart, ScatterChart } from "@/components/ui/charts";
import type { ScatterChartRow } from "@/components/ui/charts/ScatterChart";
import { M3Button } from "@/components/ui/m3-button/M3Button";
import { SegmentedControl } from "@/components/ui/segmented-control/SegmentedControl";
import { M3Select } from "@/components/ui/select/M3Select";
import { SearchInput } from "@/components/ui/input/SearchInput";
import { Skeleton } from "@/components/ui/skeleton/Skeleton";
import { ScrollArea } from "@/components/ui/scroll-area";
import { SectionHeader } from "@/components/ui/section-header";
import { BatchImagePreviewLightbox } from "../annotate/BatchImagePreviewLightbox";
import { buildProjectSegmentHref } from "../shared/projectRouteQuery";

export type DatasetAnalyticsData = DatasetAnalyticsResponse;

interface DatasetAnalyticsViewProps {
  data: DatasetAnalyticsData | null;
  loading?: boolean;
  error?: string | null;
  onRegenerate?: () => void;
  datasetId?: string;
  projectSlug?: string;
  workspaceSlug?: string;
}

function sortClasses(
  classes: DatasetAnalyticsData["classes"],
  order: "count-desc" | "count-asc" | "name-asc" | "name-desc",
) {
  const arr = [...classes];
  switch (order) {
    case "count-desc": arr.sort((a, b) => b.count - a.count); break;
    case "count-asc": arr.sort((a, b) => a.count - b.count); break;
    case "name-asc": arr.sort((a, b) => a.name.localeCompare(b.name)); break;
    case "name-desc": arr.sort((a, b) => b.name.localeCompare(a.name)); break;
  }
  return arr;
}

function downloadCsv(classes: DatasetAnalyticsData["classes"]) {
  const header = "class,total,train,valid,test";
  const rows = classes.map((c) => `${c.name},${c.count},${c.train},${c.valid},${c.test}`);
  const csv = [header, ...rows].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "class-distribution.csv";
  a.click();
  URL.revokeObjectURL(url);
}

function ImagePanel({
  imageIds,
  presignUrls,
  points,
  loading: imgLoading,
  onReset,
}: {
  imageIds: string[];
  presignUrls: Record<string, string>;
  points?: ScatterChartRow[];
  loading: boolean;
  onReset?: () => void;
}) {
  const [previewImage, setPreviewImage] = useState<{ id: string; name: string; previewUrl: string } | null>(null);
  const { t } = useTranslation("projects");
  const containerRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    const grid = gridRef.current;
    if (!container || !grid) return;

    const check = () => {
      const headerEl = container.querySelector('[data-image-header]');
      const headerH = headerEl ? headerEl.getBoundingClientRect().height : 0;
      const containerH = container.getBoundingClientRect().height;
      if (containerH === 0) return;
      const available = containerH - headerH;
      // 不需要外部状态管理，直接操作样式
      if (grid.scrollHeight > available + 2) {
        grid.style.overflowY = "auto";
      } else {
        grid.style.overflowY = "hidden";
      }
    };

    check();
    const ro = new ResizeObserver(check);
    ro.observe(container);
    ro.observe(grid);
    return () => ro.disconnect();
  }, [imageIds, presignUrls]);

  if (imgLoading) {
    return (
      <div className="flex h-full min-h-[200px] items-center justify-center">
        <i className="far fa-spinner-third fa-spin text-2xl text-muted-foreground/60" />
      </div>
    );
  }

  const pointMap = new Map((points ?? []).map((p) => [p.imageId, p]));
  const loadedImages = imageIds.filter((id) => presignUrls[id]);

  if (loadedImages.length === 0) {
    return (
      <div className="flex flex-1 items-center justify-center min-h-[300px]">
        <p className="max-w-sm text-center text-sm text-muted-foreground">
          {t("analytics.clickToViewImages")}
        </p>
      </div>
    );
  }

  const SPLIT_STYLES: Record<string, { bg: string; border: string; text: string; icon: string; label: string }> = {
  train: { bg: "bg-purple-100 dark:bg-purple-900/40", border: "border-purple-600 dark:border-purple-400", text: "text-purple-700 dark:text-purple-300", icon: "fa fa-running", label: t("analytics.train") },
  valid: { bg: "bg-sky-100 dark:bg-sky-900/40", border: "border-sky-500 dark:border-sky-400", text: "text-sky-700 dark:text-sky-300", icon: "fa fa-check", label: t("analytics.valid") },
  test: { bg: "bg-orange-100 dark:bg-orange-900/40", border: "border-orange-500 dark:border-orange-400", text: "text-orange-700 dark:text-orange-300", icon: "fa fa-flask", label: t("analytics.test") },
  };

  return (
    <>
      {previewImage && (
        <BatchImagePreviewLightbox
          image={{ id: previewImage.id, name: previewImage.name, previewUrl: previewImage.previewUrl, annotated: true }}
          onClose={() => setPreviewImage(null)}
        />
      )}
      <div ref={containerRef} className="flex flex-col gap-2 h-full overflow-hidden">
        <div data-image-header className="flex flex-row flex-wrap items-center justify-between gap-x-7 gap-y-2 shrink-0 px-4 pt-4 pb-2">
          <h1 className="text-base font-semibold text-foreground">{t("analytics.images")}</h1>
          <div className="flex gap-2">
            {onReset && (
              <M3Button variant="outlined" size="sm" onClick={onReset}>
                <i className="fas fa-undo-alt" />
                {t("analytics.reset")}
              </M3Button>
            )}
            <M3Button variant="filled" size="sm">
              <i className="far fa-tag" />
              {t("analytics.addTagsToNImages", { count: loadedImages.length })}
            </M3Button>
          </div>
        </div>
        <div className="flex-1 min-h-0 relative overflow-hidden">
          <div ref={gridRef} className="absolute inset-0 overflow-y-auto">
            <div className="grid w-full grid-cols-3 auto-rows-min gap-4 px-4 py-4 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-3 xl:grid-cols-5 2xl:grid-cols-6">
              {loadedImages.map((id) => {
                const pt = pointMap.get(id);
                const split = pt?.split ?? "";
                const splitStyle = SPLIT_STYLES[split];

                return (
                  <div key={id} className="flex w-full flex-shrink items-center justify-center rounded-md">
                    <button
                      type="button"
                      className="image group relative flex flex-shrink items-center justify-center rounded-md bg-cover bg-center bg-no-repeat shadow-none ring-2 ring-inset ring-transparent transition duration-200 hover:ring-primary hover:brightness-110 h-24 w-full cursor-pointer"
                      style={{ backgroundImage: `url(${presignUrls[id]})` }}
                      onClick={() => setPreviewImage({ id, name: pt?.imageName ?? id, previewUrl: presignUrls[id]! })}
                    >
                      {splitStyle && (
                        <div className="absolute" style={{ left: 4, bottom: 4 }}>
                          <div className={cn(
                            "relative flex h-6 select-none items-center justify-items-start gap-1.5 overflow-hidden rounded-md border-2 text-xs transition-all duration-200 w-6 px-1 group-hover:w-16 group-hover:px-1.5",
                            splitStyle.bg, splitStyle.border, splitStyle.text,
                          )}>
                            <span className={splitStyle.icon} />
                            <span className="animate-fade font-bold transition-opacity opacity-0 group-hover:opacity-100">
                              {splitStyle.label}
                            </span>
                          </div>
                        </div>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

function StatCard({ title, value, children }: { title: string; value: string | number; children?: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col gap-1.5 rounded-[var(--radius-lg)] border border-[var(--outline-variant)] bg-card p-4">
      <h3 className="text-xs font-medium text-muted-foreground">{title}</h3>
      <div className="text-2xl font-semibold text-foreground">{value}</div>
      {children ? <div className="flex flex-col gap-0.5">{children}</div> : null}
    </div>
  );
}

function StatRow({ icon, text, warning }: { icon: string; text: string; warning?: boolean }) {
  return (
    <div className={cn("flex items-center gap-1 text-xs", warning ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground")}>
      <i className={cn(icon, "text-[10px]")} />
      {text}
    </div>
  );
}

function ClassListItem({ cls, totalAnnotations, split }: { cls: DatasetAnalyticsData["classes"][number]; totalAnnotations: number; split: "all" | "train" | "valid" | "test" }) {
  const count = split === "all" ? cls.count : split === "train" ? cls.train : split === "valid" ? cls.valid : cls.test;
  const percentage = totalAnnotations > 0 ? (count / totalAnnotations) * 100 : 0;
  const trainPct = cls.count > 0 ? (cls.train / cls.count) * 100 : 0;
  const validPct = cls.count > 0 ? (cls.valid / cls.count) * 100 : 0;
  const testPct = cls.count > 0 ? (cls.test / cls.count) * 100 : 0;

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-1.5">
          <span className="text-sm font-medium text-foreground">{cls.name}</span>
          <span className="font-mono text-xs text-muted-foreground">{count}</span>
        </div>
      </div>
      <div className="flex h-5 gap-0.5 overflow-hidden rounded-full border border-[var(--outline-variant)] bg-card">
        {split === "all" ? (
          <>
            <div className="bg-purple-600 dark:bg-purple-400" style={{ width: `${trainPct}%` }} title={`Train: ${cls.train}`} />
            <div className="bg-sky-500 dark:bg-sky-400" style={{ width: `${validPct}%` }} title={`Valid: ${cls.valid}`} />
            <div className="bg-orange-500 dark:bg-orange-400" style={{ width: `${testPct}%` }} title={`Test: ${cls.test}`} />
          </>
        ) : (
          <div className={cn(split === "train" && "bg-purple-600 dark:bg-purple-400", split === "valid" && "bg-sky-500 dark:bg-sky-400", split === "test" && "bg-orange-500 dark:bg-orange-400")} style={{ width: `${percentage}%` }} />
        )}
      </div>
    </div>
  );
}

function SizeStatItem({ label, count, percentage, barColor = "bg-pink-100 dark:bg-pink-900/30 border-pink-400" }: { label: string; count: number; percentage: number; barColor?: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-[var(--radius-md)] border border-transparent p-2 transition-colors hover:border-[var(--outline-variant)] hover:bg-[var(--state-hover)]">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-foreground">{label}</span>
          <span className="font-mono text-xs text-muted-foreground">{count}</span>
        </div>
        <span className="text-xs text-muted-foreground">{percentage.toFixed(1)}%</span>
      </div>
      <div className="h-3 overflow-hidden rounded-full border border-[var(--outline-variant)] bg-card">
        <div className={cn("h-full rounded-full border", barColor)} style={{ width: `${percentage}%` }} />
      </div>
    </div>
  );
}

export function DatasetAnalyticsView({
  data,
  loading = false,
  error,
  onRegenerate,
  datasetId: propDatasetId,
  projectSlug,
}: DatasetAnalyticsViewProps) {
  const { t } = useTranslation("projects");
  const navigate = useNavigate();
  const [classSplit, setClassSplit] = useState<"all" | "train" | "valid" | "test">("all");
  const [classSearch, setClassSearch] = useState("");
  const [classSort, setClassSort] = useState<"count-desc" | "count-asc" | "name-asc" | "name-desc">("count-desc");
  const [selectedClassFilter, setSelectedClassFilter] = useState<string | null>(null);
  const [gridSize, setGridSize] = useState(50);

  const [scatterImageIds, setScatterImageIds] = useState<string[]>([]);
  const [heatmapImageIds, setHeatmapImageIds] = useState<string[]>([]);
  const [histogramImageIds, setHistogramImageIds] = useState<string[]>([]);
  const [scatterSelectedPoints, setScatterSelectedPoints] = useState<ScatterChartRow[]>([]);
  const [scatterPresignUrls, setScatterPresignUrls] = useState<Record<string, string>>({});
  const [heatmapPresignUrls, setHeatmapPresignUrls] = useState<Record<string, string>>({});
  const [histogramPresignUrls, setHistogramPresignUrls] = useState<Record<string, string>>({});
  const [presignLoading, setPresignLoading] = useState<Record<string, boolean>>({});

  const presignRequestRef = useRef<Record<string, number>>({});
  const presignCounterRef = useRef(0);

  const datasetId = propDatasetId || data?.datasetId || "";

  const loadPresignUrls = useCallback(async (imageIds: string[], panel: "scatter" | "heatmap" | "histogram") => {
    if (!datasetId || imageIds.length === 0) return;
    const setUrls = panel === "scatter" ? setScatterPresignUrls : panel === "heatmap" ? setHeatmapPresignUrls : setHistogramPresignUrls;
    const setImgIds = panel === "scatter" ? setScatterImageIds : panel === "heatmap" ? setHeatmapImageIds : setHistogramImageIds;

    presignCounterRef.current += 1;
    const requestId = presignCounterRef.current;
    presignRequestRef.current[panel] = requestId;

    setImgIds(imageIds);
    setPresignLoading((prev) => ({ ...prev, [panel]: true }));
    try {
      const urls = await batchPresignImages(datasetId, imageIds);
      if (presignRequestRef.current[panel] !== requestId) return;
      setUrls(urls);
    } catch {
      if (presignRequestRef.current[panel] !== requestId) return;
      setUrls({});
    } finally {
      if (presignRequestRef.current[panel] === requestId) {
        setPresignLoading((prev) => ({ ...prev, [panel]: false }));
      }
    }
  }, [datasetId]);

  const handleClassSearchChange = useCallback((e: ChangeEvent<HTMLInputElement>) => setClassSearch(e.target.value), []);

  const allClasses = useMemo(() => {
    if (!data) return [];
    return sortClasses(data.classes, classSort);
  }, [data, classSort]);

  const filteredClasses = useMemo(() => {
    return allClasses.filter((cls) => cls.name.toLowerCase().includes(classSearch.toLowerCase()));
  }, [allClasses, classSearch]);

  const totalAnnotations = useMemo(() => {
    if (!data) return 0;
    return data.classes.reduce((sum, cls) => sum + cls.count, 0);
  }, [data]);

  const heatmapData = data?.heatmap ?? null;

  const heatmapChartRows = useMemo((): HeatmapChartRow[] => {
    if (!heatmapData) return [];
    return heatmapData.cells.map((cell) => ({ x: String(cell.col), y: String(cell.row), value: cell.count }));
  }, [heatmapData]);

  const scatterChartRows = useMemo((): ScatterChartRow[] => {
    if (!data?.scatterPoints) return [];
    return data.scatterPoints;
  }, [data]);

  const histogramChartRows = useMemo(() => {
    if (!data) return [];
    return data.annotationHistogram;
  }, [data]);

  const splitItems = useMemo(() => [
    { value: "all" as const, label: t("analytics.allSplits"), ariaLabel: "All splits" },
    {
      value: "train" as const,
      label: (<span className="flex items-center gap-1.5"><span className="inline-block size-2.5 rounded-full border border-purple-600 bg-purple-100 dark:border-purple-400 dark:bg-purple-900/40" />{t("analytics.train")}</span>),
      ariaLabel: "Train split",
    },
    {
      value: "valid" as const,
      label: (<span className="flex items-center gap-1.5"><span className="inline-block size-2.5 rounded-full border border-sky-500 bg-sky-100 dark:border-sky-400 dark:bg-sky-900/40" />{t("analytics.valid")}</span>),
      ariaLabel: "Validation split",
    },
    {
      value: "test" as const,
      label: (<span className="flex items-center gap-1.5"><span className="inline-block size-2.5 rounded-full border border-orange-500 bg-orange-100 dark:border-orange-400 dark:bg-orange-900/40" />{t("analytics.test")}</span>),
      ariaLabel: "Test split",
    },
  ], [t]);

  const classFilterOptions = useMemo(() => {
    if (!data) return [];
    return [{ value: "all", label: t("analytics.allClasses") }, ...data.classes.map((cls) => ({ value: cls.name, label: cls.name }))];
  }, [data, t]);

  if (loading) {
    return (
      <div className="flex flex-col gap-6 p-6">
        <div className="flex items-center justify-between">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-9 w-32" />
        </div>
        <div className="grid grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-32" />
          ))}
        </div>
        <Skeleton className="h-96" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <i className="far fa-exclamation-triangle text-5xl text-amber-600/60" />
          <p className="text-muted-foreground">{error}</p>
          <M3Button variant="filled" onClick={onRegenerate}>
            <i className="far fa-sync-alt" />
            {t("analytics.retry")}
          </M3Button>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <i className="far fa-chart-bar text-5xl text-muted-foreground/30" />
          <p className="text-muted-foreground">{t("analytics.noData")}</p>
          <M3Button variant="filled" onClick={onRegenerate}>
            <i className="far fa-sync-alt" />
            {t("analytics.generateReport")}
          </M3Button>
        </div>
      </div>
    );
  }

  return (
    <ScrollArea className="h-full">
      <div className="sticky top-0 z-10 bg-card px-6 py-4 sm:py-5">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="flex items-center gap-3">
            <i className="far fa-heart-pulse text-xl text-primary" />
            <h1 className="text-xl font-medium text-foreground md:text-2xl">{t("analytics.datasetAnalytics")}</h1>
          </div>
          <div className="flex items-center gap-2">
            <p className="text-xs text-muted-foreground">{t("analytics.generatedOn", { date: data.generatedAt })}</p>
            <M3Button variant="tonal" size="sm" onClick={onRegenerate}>
              <i className="far fa-sync-alt" />
              {t("analytics.regenerate")}
            </M3Button>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-6 p-6">
        <div className="flex flex-row flex-wrap gap-3">
          <StatCard title={t("analytics.numberOfImages")} value={data.imageCount}>
            <StatRow icon="far fa-circle-check text-green-500" text={`${data.missingAnnotations} ${t("analytics.missingAnnotations")}`} />
            <StatRow icon="far fa-empty-set" text={`${data.nullExamples} ${t("analytics.nullExamples")}`} warning={data.nullExamples > 60} />
          </StatCard>
          <StatCard title={t("analytics.numberOfAnnotations")} value={data.annotationCount}>
            <StatRow icon="far fa-vector-square" text={`${data.avgAnnotationsPerImage.toFixed(1)} ${t("analytics.perImage")}`} />
            <StatRow icon="far fa-code" text={t("analytics.acrossClasses", { count: data.classCount })} />
          </StatCard>
          <StatCard title={t("analytics.averageImageSize")} value={`${data.avgImageSizeMP.toFixed(2)} mp`}>
            <StatRow icon="far fa-search-minus" text={`${t("analytics.from")} ${data.minImageSizeMP.toFixed(2)} mp`} />
            <StatRow icon="far fa-search-plus" text={`${t("analytics.to")} ${data.maxImageSizeMP.toFixed(2)} mp`} />
          </StatCard>
          <StatCard title={t("analytics.medianImageRatio")} value={`${data.medianWidth}x${data.medianHeight}`}>
            <StatRow icon="far fa-compress-wide" text={t(String(`analytics.${data.medianRatio}`))} />
          </StatCard>
        </div>

        <div className="rounded-[var(--radius-lg)] border border-[var(--outline-variant)] bg-card">
          <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
            <SectionHeader title={t("analytics.classes")} info={t("analytics.classesInfo")} titleClassName="text-base" />
            <div className="flex gap-2">
              <M3Button variant="outlined" size="sm" onClick={() => {
                if (projectSlug) { void navigate(buildProjectSegmentHref(projectSlug, "versions")); }
              }}>
                <i className="far fa-balance-scale-right" />
                {t("analytics.rebalanceSplits")}
              </M3Button>
              <M3Button variant="outlined" size="sm" onClick={() => downloadCsv(data.classes)}>
                <i className="far fa-circle-down" />
                {t("analytics.downloadCsv")}
              </M3Button>
            </div>
          </div>
          <div className="flex flex-col gap-3 p-4">
            <SearchInput value={classSearch} onChange={handleClassSearchChange} placeholder={t("analytics.searchByClassName")} />
            <div className="flex items-center justify-between pb-2">
              <SegmentedControl<"all" | "train" | "valid" | "test"> items={splitItems} value={classSplit} onChange={setClassSplit} />
              <M3Button variant="outlined" size="sm" onClick={() => {
                const next: Record<string, typeof classSort> = { "count-desc": "count-asc", "count-asc": "name-asc", "name-asc": "name-desc", "name-desc": "count-desc" };
                setClassSort(next[classSort]!);
              }}>
                {t("analytics.sort")} <i className="far fa-arrow-down-wide-short" />
              </M3Button>
            </div>
            <div className="flex flex-col gap-1">
              {filteredClasses.map((cls) => (
                <ClassListItem key={cls.name} cls={cls} totalAnnotations={totalAnnotations} split={classSplit} />
              ))}
            </div>
          </div>
        </div>

        {/* ─── Dimension Insights ─── */}
        <div className="rounded-[var(--radius-lg)] border border-[var(--outline-variant)] bg-card">
          <div className="flex flex-wrap items-start justify-between gap-4 p-4">
            <SectionHeader
              title={t("analytics.dimensionInsights")}
              info={t("analytics.dimensionInsightsInfo")}
              description={
                t("analytics.dimensionInsightsDesc", { medianWidth: data.medianWidth, medianHeight: data.medianHeight })
              }
              titleClassName="text-base"
            />
            <M3Select value={selectedClassFilter ?? "all"} onValueChange={(v) => setSelectedClassFilter(v === "all" ? null : v)} options={classFilterOptions} />
          </div>

          <div className="flex flex-col gap-5 p-4 lg:flex-row lg:items-stretch">
            <div className="flex flex-1 flex-col gap-4 min-w-0">
              <div className="overflow-hidden rounded-[var(--radius-lg)] border border-[var(--outline-variant)]">
                <ScatterChart
                  dataset={scatterChartRows}
                  height={380}
                  medianWidth={data.medianWidth}
                  medianHeight={data.medianHeight}
                  onPointClick={(row) => {
                    if (row.imageId) {
                      setScatterSelectedPoints([row]);
                      void loadPresignUrls([row.imageId], "scatter");
                    }
                  }}
                  onBrushSelect={(rows) => {
                    const ids = rows.map((r) => r.imageId).filter(Boolean) as string[];
                    setScatterSelectedPoints(rows);
                    if (ids.length > 0) void loadPresignUrls(ids, "scatter");
                  }}
                />
              </div>
              <div className="rounded-[var(--radius-lg)] border border-[var(--outline-variant)] p-3">
                <div className="mb-2 flex items-center justify-between">
                  <h4 className="text-sm font-semibold text-foreground">{t("analytics.sizes")}</h4>
                  <span className="font-mono text-xs text-muted-foreground">{t("analytics.totalImages", { count: data.imageCount })}</span>
                </div>
                <div className="flex flex-col gap-1">
                  {data.sizes.map((size) => (
                    <div
                      key={size.label}
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        const bucketLimits: Record<string, [number, number]> = { tiny: [0, 0.25], small: [0.25, 0.5], medium: [0.5, 1], large: [1, 2], jumbo: [2, Infinity] };
                        const [lo, hi] = bucketLimits[size.label] ?? [0, Infinity];
                        const matchingPoints = data.scatterPoints.filter((p) => { const mp = (p.width * p.height) / 1_000_000; return mp >= lo && mp < hi; });
                        setScatterSelectedPoints(matchingPoints);
                        const ids = matchingPoints.map((p) => p.imageId).filter(Boolean);
                        if (ids.length > 0) void loadPresignUrls(ids, "scatter");
                      }}
                      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); (e.target as HTMLElement).click(); } }}>
                      <SizeStatItem label={t(String(`analytics.${size.label}`))} count={size.count} percentage={size.percentage} />
                    </div>
                  ))}
                </div>
              </div>
              <div className="rounded-[var(--radius-lg)] border border-[var(--outline-variant)] p-3">
                <h4 className="mb-2 text-sm font-semibold text-foreground">{t("analytics.aspectRatios")}</h4>
                <div className="flex flex-col gap-3">
                  {data.aspectRatios.map((ratio) => (
                    <div
                      key={ratio.label}
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        const matchingPoints = data.scatterPoints.filter((p) => {
                          const r = p.height > 0 ? p.width / p.height : 1;
                          if (ratio.label === "tall") return r < 0.9;
                          if (ratio.label === "wide") return r > 1.1;
                          return r >= 0.9 && r <= 1.1;
                        });
                        setScatterSelectedPoints(matchingPoints);
                        const ids = matchingPoints.map((p) => p.imageId).filter(Boolean);
                        if (ids.length > 0) void loadPresignUrls(ids, "scatter");
                      }}
                      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); (e.target as HTMLElement).click(); } }}
                    >
                      <SizeStatItem label={t(String(`analytics.${ratio.label}`))} count={ratio.count} percentage={ratio.percentage} barColor="bg-muted dark:bg-[var(--surface-container-high)] border-[var(--outline-variant)]" />
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="!p-0 flex-1 min-w-0 rounded-[var(--radius-lg)] border border-[var(--outline-variant)] bg-card flex flex-col">
              <ImagePanel
                imageIds={scatterImageIds}
                presignUrls={scatterPresignUrls}
                points={scatterSelectedPoints}
                loading={presignLoading["scatter"] ?? false}
                onReset={() => { setScatterImageIds([]); setScatterPresignUrls({}); setScatterSelectedPoints([]); }}
              />
            </div>
          </div>
        </div>

        {/* ─── Annotation Heat Map ─── */}
        <div className="itemCard">
          <div className="header flex !flex-row justify-between">
            <div className="headerInfo">
              <div className="headerTitle">
                <h3 className="heading">
                  {t("analytics.annotationHeatmap")}
                  <div className="relative inline-block">
                    <div className="cursor-pointer">
                      <div className="iconFrame text-purboflow hover:bg-tint isCircle sm !h-6 !w-6">
                        <i className="far fa-info-circle" />
                      </div>
                    </div>
                  </div>
                </h3>
              </div>
              <p className="sectionDescription">{t("analytics.heatmapInfo")}</p>
            </div>
            <div className="flex items-center gap-4">
              <div className="relative">
                <M3Select value={selectedClassFilter ?? "all"} onValueChange={(v) => setSelectedClassFilter(v === "all" ? null : v)} options={classFilterOptions} />
              </div>
            </div>
            <div className="flex gap-2" />
          </div>

          <div className="flex gap-5 sm:flex-col md:flex-col lg:flex-row xl:flex-row 2xl:flex-row">
            <div>
              <div className="flex flex-col gap-2">
                <div className="overflow-hidden rounded-lg border-1 border-gray-200 bg-white">
                  {heatmapChartRows.length > 0 ? (
                    <HeatmapChart
                      dataset={heatmapChartRows}
                      height={500}
                      gridSize={gridSize}
                      onBrushSelect={(cells) => {
                        const selectedCells = new Set(cells.map((c) => `${c.x},${c.y}`));
                        const pts = data.scatterPoints;
                        if (pts.length === 0 || !heatmapData) { setHeatmapImageIds([]); setHeatmapPresignUrls({}); return; }
                        const widths = pts.map((p) => p.width);
                        const heights = pts.map((p) => p.height);
                        const minW = Math.min(...widths);
                        const rangeW = (Math.max(...widths) - minW) || 1;
                        const minH = Math.min(...heights);
                        const rangeH = (Math.max(...heights) - minH) || 1;
                        const cols = heatmapData.cols;
                        const rows = heatmapData.rows;
                        const matchingIds = pts
                          .filter((p) => {
                            const col = Math.min(Math.floor(((p.width - minW) / rangeW) * cols), cols - 1);
                            const row = Math.min(Math.floor(((p.height - minH) / rangeH) * rows), rows - 1);
                            return selectedCells.has(`${col},${row}`);
                          })
                          .map((p) => p.imageId)
                          .filter((id): id is string => Boolean(id));
                        if (matchingIds.length > 0) { void loadPresignUrls(matchingIds, "heatmap"); }
                        else { setHeatmapImageIds([]); setHeatmapPresignUrls({}); }
                      }}
                    />
                  ) : (
                    <div className="flex items-center justify-center" style={{ height: 500 }}>
                      <div className="flex flex-col items-center justify-center gap-4">
                        <i className="fa-light fa-grid-2 text-4xl text-tertiary" />
                        <p className="m-0 max-w-sm text-center text-sm text-tertiary">{t("analytics.noAnnotationData")}</p>
                      </div>
                    </div>
                  )}
                </div>

                {heatmapData && (
                  <div className="bodyCard !overflow-visible">
                    <div className="flex flex-col gap-2">
                      <div className="my-2 text-center text-sm">
                        <b>{t("analytics.legendTitle")}</b>
                        <div className="relative inline-block">
                          <div className="cursor-pointer">
                            <div className="iconFrame text-purboflow hover:bg-tint isCircle sm ml-2 !h-3 !w-3 text-center">
                              <i className="far fa-info-circle" />
                            </div>
                          </div>
                        </div>
                      </div>
                      <div className="labels relative flex h-4 gap-2">
                        <span className="absolute text-xs text-gray-500" style={{ left: "0%", transform: "translateX(0px)", whiteSpace: "nowrap" }}>Min ({heatmapData.legend.min})</span>
                        <span className="absolute text-xs text-gray-500" style={{ left: "25%", transform: "translateX(-50%)", whiteSpace: "nowrap" }}>Q1 ({heatmapData.legend.q1})</span>
                        <span className="absolute text-xs text-gray-500" style={{ left: "50%", transform: "translateX(-50%)", whiteSpace: "nowrap" }}>Median ({heatmapData.legend.median})</span>
                        <span className="absolute text-xs text-gray-500" style={{ left: "75%", transform: "translateX(-50%)", whiteSpace: "nowrap" }}>Q3 ({heatmapData.legend.q3})</span>
                        <span className="absolute text-xs text-gray-500" style={{ left: "100%", transform: "translateX(-100%)", whiteSpace: "nowrap" }}>Max ({heatmapData.legend.max})</span>
                      </div>
                      <div className="h-5 w-full rounded-lg border-1 border-gray-200" style={{ background: "linear-gradient(90deg, #ffffff 0%, #add8e6 25%, #3084ce 50%, #ff7f0e 75%, #d62728 100%)" }} />
                    </div>
                    <div className="flex items-center gap-2">
                      <M3Select value={String(gridSize)} onValueChange={(v) => setGridSize(Number(v))} options={[{ value: "25", label: "25 x 25" }, { value: "50", label: "50 x 50" }, { value: "100", label: "100 x 100" }]} />
                    </div>
                    <div className="flex items-center gap-2">
                      <button className="toggle custom-toggle-class" id="headlessui-switch-:r4m:" role="switch" type="button" tabIndex={0} aria-checked="false" data-headlessui-state="">
                        <span className="sr-only">{t("analytics.showBoxes")}</span>
                        <span aria-hidden="true" className="switch" />
                      </button>
                      <p className="!m-0 text-xs text-secondary">{t("analytics.showBoxes")}</p>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="selectedImages bodyCard max-h-[700px] flex-grow bg-white !p-0">
              <ImagePanel
                imageIds={heatmapImageIds}
                presignUrls={heatmapPresignUrls}
                points={[]}
                loading={presignLoading["heatmap"] ?? false}
                onReset={() => { setHeatmapImageIds([]); setHeatmapPresignUrls({}); }}
              />
            </div>
          </div>
        </div>

        {/* ─── Histogram of Object Count by Image ─── */}
        <div className="rounded-[var(--radius-lg)] border border-[var(--outline-variant)] bg-card">
          <div className="flex flex-wrap items-start justify-between gap-4 p-4">
            <SectionHeader title={t("analytics.histogramOfObjectCount")} info={t("analytics.histogramInfo")} titleClassName="text-base" />
            <M3Select value={selectedClassFilter ?? "all"} onValueChange={(v) => setSelectedClassFilter(v === "all" ? null : v)} options={classFilterOptions} />
          </div>

          <div className="flex flex-col gap-5 p-4 lg:flex-row lg:items-stretch">
            <div className="flex flex-1 flex-col min-w-0">
              <BarChart
                dataset={histogramChartRows}
                xAxisKey="annotationCount"
                series={[{ dataKey: "frequency", label: t("analytics.frequency"), color: "var(--primary)" }]}
                height={300}
                onBarClick={() => { setHistogramImageIds([]); setHistogramPresignUrls({}); }}
              />
            </div>
            <div className="!p-0 flex-1 min-w-0 rounded-[var(--radius-lg)] border border-[var(--outline-variant)] bg-card flex flex-col">
              <ImagePanel
                imageIds={histogramImageIds}
                presignUrls={histogramPresignUrls}
                points={[]}
                loading={presignLoading["histogram"] ?? false}
                onReset={() => { setHistogramImageIds([]); setHistogramPresignUrls({}); }}
              />
            </div>
          </div>
        </div>
      </div>
    </ScrollArea>
  );
}
