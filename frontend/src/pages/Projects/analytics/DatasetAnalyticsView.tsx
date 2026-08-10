import { type ChangeEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { cn } from "@/lib/utils";
import { cardClass, sectionTitleClass } from "@/lib/m3Classes";
import type { DatasetAnalyticsResponse } from "@/api/datasets";
import { batchPresignImages } from "@/api/datasets";
import type { HeatmapChartRow } from "@/components/ui/charts";
import { BarChart, HeatmapChart, ScatterChart } from "@/components/ui/charts";
import type { ScatterChartRow } from "@/components/ui/charts/ScatterChart";
import { Button } from "@/components/ui/button";
import { M3Select } from "@/components/ui/select/M3Select";
import { SearchInput } from "@/components/ui/input/SearchInput";
import { Skeleton } from "@/components/ui/skeleton/Skeleton";
import { ScrollArea } from "@/components/ui/scroll-area";
import { StatCard } from "@/components/ui/stat-card";
import { ProjectPageHeader } from "../shared/ProjectPageHeader";
import { BatchImagePreviewLightbox } from "../annotate/BatchImagePreviewLightbox";
import { buildProjectSegmentHref } from "../shared/projectRouteQuery";
import type { ProjectDataset } from "../shared/projectDatasetStore";
import { buildAnnotationHeatmap, buildCellImageMap, heatmapToChartRows } from "./annotationAnalyticsGeometry";

export type DatasetAnalyticsData = DatasetAnalyticsResponse;

interface DatasetAnalyticsViewProps {
  data: DatasetAnalyticsData | null;
  loading?: boolean;
  error?: string | null;
  onRegenerate?: () => void;
  datasetId?: string;
  projectSlug?: string;
  workspaceSlug?: string;
  rawDataset?: ProjectDataset | null;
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
        <i className="far fa-spinner fa-spin text-2xl text-muted-foreground/60" />
      </div>
    );
  }

  const pointMap = new Map((points ?? []).map((p) => [p.imageId, p]));
  const loadedImages = imageIds.filter((id) => presignUrls[id]);

  if (loadedImages.length === 0) {
    return (
      <div className="flex min-h-[300px] flex-1 items-center justify-center">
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
      <div ref={containerRef} className="flex h-full flex-col gap-2 overflow-hidden">
        <div data-image-header className="flex shrink-0 flex-row flex-wrap items-center justify-between gap-x-7 gap-y-2 px-4 pb-2 pt-4">
          <h1 className="text-base font-semibold text-foreground">{t("analytics.images")}</h1>
          <div className="flex gap-2">
            {onReset && (
              <Button variant="outline" size="sm" onClick={onReset}>
                <i className="fas fa-undo-alt" />
                {t("analytics.reset")}
              </Button>
            )}
            <Button variant="default" size="sm">
              <i className="far fa-tag" />
              {t("analytics.addTagsToNImages", { count: loadedImages.length })}
            </Button>
          </div>
        </div>
        <div className="relative min-h-0 flex-1 overflow-hidden">
          <div ref={gridRef} className="absolute inset-0 overflow-y-auto">
            <div className="grid w-full auto-rows-min grid-cols-3 gap-4 px-4 py-4 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-3 xl:grid-cols-5 2xl:grid-cols-6">
              {loadedImages.map((id) => {
                const pt = pointMap.get(id);
                const split = pt?.split ?? "";
                const splitStyle = SPLIT_STYLES[split];

                return (
                  <div key={id} className="flex w-full flex-shrink items-center justify-center rounded-md">
                    <button
                      type="button"
                      className="image group relative flex h-24 w-full flex-shrink cursor-pointer items-center justify-center rounded-md bg-cover bg-center bg-no-repeat shadow-none ring-2 ring-inset ring-transparent transition duration-200 hover:ring-primary hover:brightness-110"
                      style={{ backgroundImage: `url(${presignUrls[id]})` }}
                      onClick={() => setPreviewImage({ id, name: pt?.imageName ?? id, previewUrl: presignUrls[id]! })}
                    >
                      {splitStyle && (
                        <div className="absolute" style={{ left: 4, bottom: 4 }}>
                          <div className={cn(
                            "relative flex h-6 w-6 select-none items-center justify-items-start gap-1.5 overflow-hidden rounded-md border-2 px-1 text-xs transition-all duration-200 group-hover:w-16 group-hover:px-1.5",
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
      <div className="flex h-5 gap-0.5 overflow-hidden rounded-full border border-white/[0.06] bg-[var(--surface-container)] shadow-none">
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
    <div className="flex flex-col gap-1 rounded-lg bg-[var(--surface-container)] px-3 py-2 transition-colors hover:bg-[var(--surface-container)]/80">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-foreground">{label}</span>
          <span className="font-mono text-xs text-muted-foreground">{count}</span>
        </div>
        <span className="text-xs text-muted-foreground">{percentage.toFixed(1)}%</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full border border-white/[0.06] bg-[var(--surface-container-high)] shadow-none">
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
  rawDataset,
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

  const heatmapData = useMemo(() => {
    if (rawDataset && rawDataset.images.length > 0) {
      const clientHeatmap = buildAnnotationHeatmap(rawDataset, selectedClassFilter, gridSize, gridSize);
      if (clientHeatmap) return clientHeatmap;
    }
    return data?.heatmap ?? null;
  }, [data?.heatmap, rawDataset, selectedClassFilter, gridSize]);

  const cellImageMap = useMemo((): Record<string, string[]> => {
    if (!rawDataset || rawDataset.images.length === 0) return {};
    return buildCellImageMap(rawDataset, selectedClassFilter, gridSize, gridSize);
  }, [rawDataset, selectedClassFilter, gridSize]);

  const heatmapChartRows = useMemo((): HeatmapChartRow[] => {
    if (!heatmapData) return [];
    return heatmapToChartRows(heatmapData);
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
      label: (<span className="flex items-center gap-1.5"><span className="inline-block size-2.5 rounded-full border border-purple-600 bg-primary/20 dark:border-primary dark:bg-primary/20" />{t("analytics.train")}</span>),
      ariaLabel: "Train split",
    },
    {
      value: "valid" as const,
      label: (<span className="flex items-center gap-1.5"><span className="inline-block size-2.5 rounded-full border border-sky-500 bg-sky-500/20 dark:border-sky-500 dark:bg-sky-500/20" />{t("analytics.valid")}</span>),
      ariaLabel: "Validation split",
    },
    {
      value: "test" as const,
      label: (<span className="flex items-center gap-1.5"><span className="inline-block size-2.5 rounded-full border border-orange-500 bg-orange-500/20 dark:border-orange-500 dark:bg-orange-500/20" />{t("analytics.test")}</span>),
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
          <Button variant="default" onClick={onRegenerate}>
            <i className="far fa-sync-alt" />
            {t("analytics.retry")}
          </Button>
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
          <Button variant="default" onClick={onRegenerate}>
            <i className="far fa-sync-alt" />
            {t("analytics.generateReport")}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <ScrollArea className="h-full">
      <ProjectPageHeader
        icon="far fa-heart-pulse"
        title={t("analytics.datasetAnalytics")}
        actions={
          <div className="flex items-center gap-2">
            <p className="text-xs text-muted-foreground">{t("analytics.generatedOn", { date: data.generatedAt })}</p>
            <Button variant="secondary" size="sm" onClick={onRegenerate}>
              <i className="far fa-sync-alt" />
              {t("analytics.regenerate")}
            </Button>
          </div>
        }
      />

      <div className="flex flex-col gap-6 p-6">
        {/* ── 概览统计 ── */}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            title={t("analytics.numberOfImages")}
            value={data.imageCount}
            icon="far fa-images"
            metadata={[
              { icon: "far fa-circle-check text-emerald-500", text: `${data.missingAnnotations} ${t("analytics.missingAnnotations")}` },
              { icon: "far fa-ban", text: `${data.nullExamples} ${t("analytics.nullExamples")}`, warning: data.nullExamples > 60 },
            ]}
          />
          <StatCard
            title={t("analytics.numberOfAnnotations")}
            value={data.annotationCount}
            icon="far fa-vector-square"
            metadata={[
              { icon: "far fa-chart-line", text: `${data.avgAnnotationsPerImage.toFixed(1)} ${t("analytics.perImage")}` },
              { icon: "far fa-tags", text: t("analytics.acrossClasses", { count: data.classCount }) },
            ]}
          />
          <StatCard
            title={t("analytics.averageImageSize")}
            value={`${data.avgImageSizeMP.toFixed(2)} mp`}
            icon="far fa-expand"
            metadata={[
              { icon: "far fa-arrow-down-right-to-square", text: `${t("analytics.from")} ${data.minImageSizeMP.toFixed(2)} mp` },
              { icon: "far fa-arrow-up-right-from-square", text: `${t("analytics.to")} ${data.maxImageSizeMP.toFixed(2)} mp` },
            ]}
          />
          <StatCard
            title={t("analytics.medianImageRatio")}
            value={`${data.medianWidth}×${data.medianHeight}`}
            icon="far fa-up-down-left-right"
            metadata={[
              { icon: "far fa-shuffle", text: t(String(`analytics.${data.medianRatio}`)) },
            ]}
          />
        </div>

        {/* ── 类别分布 ── */}
        <section className="flex flex-col gap-3">
          <h2 className={sectionTitleClass}>{t("analytics.classes")}</h2>
          <div className={cardClass}>
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <SearchInput value={classSearch} onChange={handleClassSearchChange} placeholder={t("analytics.searchByClassName")} />
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" onClick={() => {
                    if (projectSlug) { void navigate(buildProjectSegmentHref(projectSlug, "versions")); }
                  }}>
                    <i className="far fa-scale-balanced" />
                    {t("analytics.rebalanceSplits")}
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => downloadCsv(data.classes)}>
                    <i className="far fa-circle-down" />
                    {t("analytics.downloadCsv")}
                  </Button>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-2">
                  {splitItems.map((item) => {
                    const active = classSplit === item.value;
                    return (
                      <button
                        key={item.value}
                        type="button"
                        onClick={() => setClassSplit(item.value)}
                        className={cn(
                          "inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-colors",
                          active
                            ? "bg-primary text-primary-foreground"
                            : "bg-[var(--surface-container)] text-muted-foreground hover:bg-[var(--state-hover)] hover:text-foreground",
                        )}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
                <Button variant="outline" size="sm" onClick={() => {
                  const next: Record<string, typeof classSort> = { "count-desc": "count-asc", "count-asc": "name-asc", "name-asc": "name-desc", "name-desc": "count-desc" };
                  setClassSort(next[classSort]!);
                }}>
                  {t("analytics.sort")} <i className="far fa-arrow-down-wide-short" />
                </Button>
              </div>
              <div className="flex flex-col gap-3">
                {filteredClasses.map((cls) => (
                  <ClassListItem key={cls.name} cls={cls} totalAnnotations={totalAnnotations} split={classSplit} />
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ── 尺寸洞察 ── */}
        <section className="flex flex-col gap-3">
          <h2 className={sectionTitleClass}>{t("analytics.dimensionInsights")}</h2>
          <div className={cardClass}>
            <div className="flex flex-col gap-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-muted-foreground">{t("analytics.dimensionInsightsDesc", { medianWidth: data.medianWidth, medianHeight: data.medianHeight })}</p>
                <M3Select value={selectedClassFilter ?? "all"} onValueChange={(v) => setSelectedClassFilter(v === "all" ? null : v)} options={classFilterOptions} />
              </div>

              <div className="flex flex-col gap-5 lg:flex-row lg:items-stretch">
                <div className="flex min-w-0 flex-1 flex-col gap-4">
                  <div className="overflow-hidden rounded-xl bg-[var(--surface-container-high)]">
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

                  <div className="rounded-xl bg-[var(--surface-container-high)] p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <h4 className="text-sm font-semibold text-foreground">{t("analytics.sizes")}</h4>
                      <span className="font-mono text-xs text-muted-foreground">{t("analytics.totalImages", { count: data.imageCount })}</span>
                    </div>
                    <div className="flex flex-col gap-2">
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

                  <div className="rounded-xl bg-[var(--surface-container-high)] p-4">
                    <h4 className="mb-3 text-sm font-semibold text-foreground">{t("analytics.aspectRatios")}</h4>
                    <div className="flex flex-col gap-2">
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

                <div className="min-w-0 flex-1 flex-col overflow-hidden rounded-xl bg-[var(--surface-container-high)] lg:flex">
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
          </div>
        </section>

        {/* ── 标注热力图 ── */}
        <section className="flex flex-col gap-3">
          <h2 className={sectionTitleClass}>{t("analytics.annotationHeatmap")}</h2>
          <div className={cardClass}>
            <div className="flex flex-col gap-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-muted-foreground">{t("analytics.heatmapInfo")}</p>
                <M3Select value={selectedClassFilter ?? "all"} onValueChange={(v) => setSelectedClassFilter(v === "all" ? null : v)} options={classFilterOptions} />
              </div>

              <div className="flex flex-col gap-5 lg:flex-row lg:items-stretch">
                <div className="flex min-w-0 flex-1 flex-col gap-4">
                  <div className="overflow-hidden rounded-xl bg-[var(--surface-container-high)]">
                    {heatmapChartRows.length > 0 ? (
                      <HeatmapChart
                        dataset={heatmapChartRows}
                        cols={heatmapData?.cols ?? 50}
                        rows={heatmapData?.rows ?? 50}
                        height={500}
                        onBrushSelect={(cells) => {
                          const imageMap = Object.keys(cellImageMap).length > 0
                            ? cellImageMap
                            : heatmapData?.cellImageMap ?? {};
                          const matchingIds = new Set<string>();
                          for (const cell of cells) {
                            const key = `${cell.x},${cell.y}`;
                            const ids = imageMap[key];
                            if (ids) {
                              for (const id of ids) {
                                matchingIds.add(id);
                              }
                            }
                          }
                          const idList = [...matchingIds];
                          if (idList.length > 0) {
                            void loadPresignUrls(idList, "heatmap");
                          } else {
                            setHeatmapImageIds([]);
                            setHeatmapPresignUrls({});
                          }
                        }}
                      />
                    ) : (
                      <div className="flex items-center justify-center" style={{ height: 500 }}>
                        <div className="flex flex-col items-center justify-center gap-4">
                          <i className="far fa-table-cells text-4xl text-primary/50" />
                          <p className="m-0 max-w-sm text-center text-sm text-muted-foreground">{t("analytics.noAnnotationData")}</p>
                        </div>
                      </div>
                    )}
                  </div>

                  {heatmapData && (
                    <div className="rounded-xl bg-[var(--surface-container-high)] p-4">
                      <div className="mb-3 flex items-center justify-between">
                        <h4 className="text-sm font-semibold text-foreground">{t("analytics.legendTitle")}</h4>
                        <M3Select value={String(gridSize)} onValueChange={(v) => setGridSize(Number(v))} options={[{ value: "25", label: "25 × 25" }, { value: "50", label: "50 × 50" }, { value: "100", label: "100 × 100" }]} />
                      </div>
                      <div className="mb-2 grid grid-cols-5 text-xs text-muted-foreground">
                        <span>Min ({heatmapData.legend.min})</span>
                        <span className="text-center">Q1 ({heatmapData.legend.q1})</span>
                        <span className="text-center">Median ({heatmapData.legend.median})</span>
                        <span className="text-center">Q3 ({heatmapData.legend.q3})</span>
                        <span className="text-right">Max ({heatmapData.legend.max})</span>
                      </div>
                      <div className="h-4 w-full rounded-md border border-white/[0.06] bg-[var(--surface-container)]" style={{ background: "linear-gradient(90deg, #ffffff 0%, #add8e6 25%, #3084ce 50%, #ff7f0e 75%, #d62728 100%)" }} />
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1 flex-col overflow-hidden rounded-xl bg-[var(--surface-container-high)] lg:flex">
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
          </div>
        </section>

        {/* ── 目标数量直方图 ── */}
        <section className="flex flex-col gap-3">
          <h2 className={sectionTitleClass}>{t("analytics.histogramOfObjectCount")}</h2>
          <div className={cardClass}>
            <div className="flex flex-col gap-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-muted-foreground">{t("analytics.histogramInfo")}</p>
                <M3Select value={selectedClassFilter ?? "all"} onValueChange={(v) => setSelectedClassFilter(v === "all" ? null : v)} options={classFilterOptions} />
              </div>

              <div className="flex flex-col gap-5 lg:flex-row lg:items-stretch">
                <div className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl bg-[var(--surface-container-high)]">
                  <BarChart
                    dataset={histogramChartRows}
                    xAxisKey="annotationCount"
                    series={[{ dataKey: "frequency", label: t("analytics.frequency"), color: "var(--primary)" }]}
                    height={300}
                    onBarClick={() => { setHistogramImageIds([]); setHistogramPresignUrls({}); }}
                  />
                </div>
                <div className="min-w-0 flex-1 flex-col overflow-hidden rounded-xl bg-[var(--surface-container-high)] lg:flex">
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
        </section>
      </div>
    </ScrollArea>
  );
}
