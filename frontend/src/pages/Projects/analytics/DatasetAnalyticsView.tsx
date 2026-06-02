import { type ChangeEvent, useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import type { ProjectDataset } from "../shared/projectDatasetStore";
import { pe } from "../shared/projectM3Classes";
import type { HeatmapChartRow } from "@/components/ui/charts";
import { BarChart, HeatmapChart, ScatterChart } from "@/components/ui/charts";
import type {
  AnnotationHeatmapResult,
  DimensionScatterPoint,
} from "./annotationAnalyticsGeometry";
import {
  buildAnnotationHeatmap,
  buildDimensionScatter,
  heatmapToChartRows,
  scatterToChartRows,
} from "./annotationAnalyticsGeometry";
import { Checkbox } from "@/components/ui/checkbox";
import { M3Button } from "@/components/ui/m3-button/M3Button";
import { SegmentedControl } from "@/components/ui/segmented-control/SegmentedControl";
import { M3Select } from "@/components/ui/select/M3Select";
import { SearchInput } from "@/components/ui/input/SearchInput";
import { ScrollArea } from "@/components/ui/scroll-area/ScrollArea";
import { Skeleton } from "@/components/ui/skeleton/Skeleton";

/* ─── 数据类型 ─── */
export interface DatasetAnalyticsData {
  generatedAt: string;
  imageCount: number;
  annotationCount: number;
  avgAnnotationsPerImage: number;
  classCount: number;
  missingAnnotations: number;
  nullExamples: number;
  avgImageSizeMP: number;
  minImageSizeMP: number;
  maxImageSizeMP: number;
  medianWidth: number;
  medianHeight: number;
  medianRatio: "tall" | "wide" | "square";
  classes: Array<{
    name: string;
    count: number;
    train: number;
    valid: number;
    test: number;
  }>;
  sizes: Array<{
    label: string;
    count: number;
    percentage: number;
  }>;
  aspectRatios: Array<{
    label: string;
    count: number;
    percentage: number;
  }>;
  annotationHistogram: Array<{
    annotationCount: number;
    frequency: number;
  }>;
}

interface DatasetAnalyticsViewProps {
  data: DatasetAnalyticsData | null;
  dataset?: ProjectDataset;
  loading?: boolean;
  onRegenerate?: () => void;
}

function parseHeatmapGridSize(value: string): { cols: number; rows: number } {
  const [a, b] = value.split("x").map((n) => parseInt(n, 10));
  const cols = Number.isFinite(a) && a > 0 ? a : 50;
  const rows = Number.isFinite(b) && b > 0 ? b : cols;
  return { cols, rows };
}

/* ─── 统计卡片组件 ─── */
function StatCard({
  title,
  value,
  metadata,
  icon,
}: {
  title: string;
  value: string | number;
  metadata?: Array<{ icon: string; text: string; warning?: boolean }>;
  icon: string;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-gray-200 bg-card p-4">
      <div className="flex items-center gap-2">
        <i className={cn(icon, "text-sm text-primary")} />
        <span className="text-xs font-medium text-muted-foreground">{title}</span>
      </div>
      <div className="text-2xl font-semibold text-foreground">{value}</div>
      {metadata && metadata.length > 0 && (
        <div className="flex flex-col gap-1">
          {metadata.map((item, i) => (
            <div key={i} className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <i
                className={cn(
                  "fa-fw far",
                  item.icon,
                  item.warning && "text-warning"
                )}
              />
              <span>{item.text}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ─── 类别分布柱状图 ─── */
function ClassDistributionChart({
  classes,
  split,
}: {
  classes: DatasetAnalyticsData["classes"];
  split: "all" | "train" | "valid" | "test";
}) {
  const chartData = useMemo(() => {
    return classes.map((cls) => ({
      class: cls.name,
      count:
        split === "all"
          ? cls.count
          : split === "train"
          ? cls.train
          : split === "valid"
          ? cls.valid
          : cls.test,
    }));
  }, [classes, split]);

  return (
    <BarChart
      dataset={chartData}
      xAxisKey="class"
      series={[{ dataKey: "count", label: "Annotations", color: "var(--primary)" }]}
      height={280}
    />
  );
}

/* ─── 类别列表项 ─── */
function ClassListItem({
  cls,
  totalAnnotations,
  split,
}: {
  cls: DatasetAnalyticsData["classes"][number];
  totalAnnotations: number;
  split: "all" | "train" | "valid" | "test";
}) {
  const count =
    split === "all"
      ? cls.count
      : split === "train"
      ? cls.train
      : split === "valid"
      ? cls.valid
      : cls.test;
  const percentage = totalAnnotations > 0 ? (count / totalAnnotations) * 100 : 0;

  const trainWidth = cls.count > 0 ? (cls.train / cls.count) * 100 : 0;
  const validWidth = cls.count > 0 ? (cls.valid / cls.count) * 100 : 0;
  const testWidth = cls.count > 0 ? (cls.test / cls.count) * 100 : 0;

  return (
    <div className="flex flex-col gap-1.5 rounded-md border border-transparent p-2 transition-colors hover:border-gray-200 hover:bg-gray-50">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-foreground">{cls.name}</span>
          <span className="font-mono text-xs text-muted-foreground">{count}</span>
        </div>
        <span className="text-xs text-muted-foreground">{percentage.toFixed(1)}%</span>
      </div>
      <div className="flex h-2 gap-0.5 overflow-hidden rounded-full">
        {split === "all" ? (
          <>
            <div className="bg-primary" style={{ width: `${trainWidth}%` }} />
            <div className="bg-info" style={{ width: `${validWidth}%` }} />
            <div className="bg-warning" style={{ width: `${testWidth}%` }} />
          </>
        ) : (
          <div
            className={cn(
              split === "train" && "bg-primary",
              split === "valid" && "bg-info",
              split === "test" && "bg-warning"
            )}
            style={{ width: "100%" }}
          />
        )}
      </div>
    </div>
  );
}

/* ─── 尺寸统计项 ─── */
function SizeStatItem({
  label,
  count,
  percentage,
}: {
  label: string;
  count: number;
  percentage: number;
}) {
  return (
    <div className="flex flex-col gap-1 rounded-md border border-transparent p-2 transition-colors hover:border-gray-200 hover:bg-gray-50">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-foreground">{label}</span>
          <span className="font-mono text-xs text-muted-foreground">{count}</span>
        </div>
        <span className="text-xs text-muted-foreground">{percentage.toFixed(1)}%</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-gray-100">
        <div className="h-full rounded-full bg-gray-400" style={{ width: `${percentage}%` }} />
      </div>
    </div>
  );
}

/* ─── 主组件 ─── */
export function DatasetAnalyticsView({
  data,
  dataset,
  loading = false,
  onRegenerate,
}: DatasetAnalyticsViewProps) {
  const [classSplit, setClassSplit] = useState<"all" | "train" | "valid" | "test">("all");
  const [classSearch, setClassSearch] = useState("");
  const [selectedSizeClass, setSelectedSizeClass] = useState<string | null>(null);
  const [heatmapGridSize, setHeatmapGridSize] = useState("50x50");

  const handleClassSearchChange = useMemo(() => (e: ChangeEvent<HTMLInputElement>) => {
    setClassSearch(e.target.value);
  }, []);

  const filteredClasses = useMemo(() => {
    if (!data) return [];
    return data.classes.filter((cls) =>
      cls.name.toLowerCase().includes(classSearch.toLowerCase())
    );
  }, [data, classSearch]);

  const totalAnnotations = useMemo(() => {
    if (!data) return 0;
    return data.classes.reduce((sum, cls) => sum + cls.count, 0);
  }, [data]);

  const heatmapData = useMemo((): AnnotationHeatmapResult | null => {
    if (!dataset) return null;
    const { cols, rows } = parseHeatmapGridSize(heatmapGridSize);
    return buildAnnotationHeatmap(dataset, selectedSizeClass, cols, rows);
  }, [dataset, selectedSizeClass, heatmapGridSize]);

  const heatmapChartRows = useMemo((): HeatmapChartRow[] => {
    if (!heatmapData) return [];
    return heatmapToChartRows(heatmapData);
  }, [heatmapData]);

  const scatterPoints = useMemo((): DimensionScatterPoint[] => {
    if (!dataset) return [];
    return buildDimensionScatter(dataset, selectedSizeClass);
  }, [dataset, selectedSizeClass]);

  const scatterChartRows = useMemo(() => scatterToChartRows(scatterPoints), [scatterPoints]);

  const histogramChartRows = useMemo(() => {
    if (!data) return [];
    return data.annotationHistogram.map((item) => ({
      bucket: String(item.annotationCount),
      frequency: item.frequency,
    }));
  }, [data]);

  const splitItems = useMemo(
    () => [
      { value: "all" as const, label: "All Splits", ariaLabel: "All splits" },
      {
        value: "train" as const,
        label: (
          <span className="flex items-center gap-1.5">
            <span className="inline-block size-2.5 rounded-full border border-primary bg-primary/20" />
            Train
          </span>
        ),
        ariaLabel: "Train split",
      },
      {
        value: "valid" as const,
        label: (
          <span className="flex items-center gap-1.5">
            <span className="inline-block size-2.5 rounded-full border border-info bg-info/20" />
            Valid
          </span>
        ),
        ariaLabel: "Validation split",
      },
      {
        value: "test" as const,
        label: (
          <span className="flex items-center gap-1.5">
            <span className="inline-block size-2.5 rounded-full border border-warning bg-warning/20" />
            Test
          </span>
        ),
        ariaLabel: "Test split",
      },
    ],
    []
  );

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

  if (!data) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <i className="far fa-chart-bar text-5xl text-muted-foreground/30" />
          <p className="text-muted-foreground">暂无分析数据</p>
          <M3Button variant="filled" onClick={onRegenerate}>
            <i className="far fa-sync-alt" />
            生成分析报告
          </M3Button>
        </div>
      </div>
    );
  }

  return (
    <ScrollArea className="h-full">
      <div className="flex flex-col gap-6 p-6">
        {/* ─── 顶部标题栏 ─── */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className={pe.iconFrame}>
              <i className="far fa-heart-pulse" />
            </div>
            <div>
              <h1 className="text-xl font-semibold text-foreground">Dataset Analytics</h1>
              <p className="text-xs text-muted-foreground">
                Generated on {data.generatedAt}
              </p>
            </div>
          </div>
          <M3Button variant="tonal" onClick={onRegenerate}>
            <i className="far fa-sync-alt" />
            Regenerate
          </M3Button>
        </div>

        {/* ─── 统计卡片 ─── */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            title="Number of Images"
            value={data.imageCount}
            icon="far fa-image"
            metadata={[
              { icon: "fa-circle-check", text: `${data.missingAnnotations} missing annotations` },
              { icon: "fa-empty-set", text: `${data.nullExamples} null examples`, warning: data.nullExamples > 0 },
            ]}
          />
          <StatCard
            title="Number of Annotations"
            value={data.annotationCount}
            icon="far fa-vector-square"
            metadata={[
              { icon: "fa-code", text: `${data.avgAnnotationsPerImage.toFixed(1)} per image (average)` },
              { icon: "fa-code", text: `Across ${data.classCount} classes` },
            ]}
          />
          <StatCard
            title="Average Image Size"
            value={`${data.avgImageSizeMP.toFixed(2)} mp`}
            icon="far fa-expand"
            metadata={[
              { icon: "fa-search-minus", text: `from ${data.minImageSizeMP.toFixed(2)} mp` },
              { icon: "fa-search-plus", text: `to ${data.maxImageSizeMP.toFixed(2)} mp` },
            ]}
          />
          <StatCard
            title="Median Image Ratio"
            value={`${data.medianWidth}x${data.medianHeight}`}
            icon="far fa-compress"
            metadata={[
              {
                icon: data.medianRatio === "tall" ? "fa-arrows-up-down" : "fa-arrows-left-right",
                text: data.medianRatio,
              },
            ]}
          />
        </div>

        {/* ─── 类别分布 ─── */}
        <div className="rounded-lg border border-gray-200 bg-card">
          <div className="flex items-center justify-between border-b border-gray-200 p-4">
            <div>
              <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
                Classes
                <span className="inline-flex size-5 items-center justify-center rounded-full text-xs text-muted-foreground hover:text-foreground">
                  <i className="far fa-info-circle" />
                </span>
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Overview of the number of annotations for each class in your dataset.
              </p>
            </div>
            <div className="flex gap-2">
              <M3Button variant="outlined" size="sm">
                <i className="far fa-balance-scale-right" />
                Rebalance Splits
              </M3Button>
              <M3Button variant="outlined" size="sm">
                <i className="far fa-download" />
                Download CSV
              </M3Button>
            </div>
          </div>

          <div className="flex flex-col gap-4 p-4">
            <SearchInput
              value={classSearch}
              onChange={handleClassSearchChange}
              placeholder="Search by class name"
            />

            <div className="flex items-center justify-between">
              <SegmentedControl<"all" | "train" | "valid" | "test">
                items={splitItems}
                value={classSplit}
                onChange={setClassSplit}
              />
              <M3Button variant="text" size="sm">
                Sort
                <i className="far fa-arrow-down-wide-short" />
              </M3Button>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <ClassDistributionChart classes={filteredClasses} split={classSplit} />
              <div className="flex flex-col gap-1">
                {filteredClasses.map((cls) => (
                  <ClassListItem
                    key={cls.name}
                    cls={cls}
                    totalAnnotations={totalAnnotations}
                    split={classSplit}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* ─── 尺寸洞察 ─── */}
        <div className="rounded-lg border border-gray-200 bg-card">
          <div className="flex items-center justify-between border-b border-gray-200 p-4">
            <div>
              <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
                Dimension Insights
                <span className="inline-flex size-5 items-center justify-center rounded-full text-xs text-muted-foreground hover:text-foreground">
                  <i className="far fa-info-circle" />
                </span>
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Overview of the sizes and aspect ratios of the images in your dataset.
                <br />
                <br />
                The dashed lines represent the <span className="font-bold">median width</span> (
                <span className="font-mono">{data.medianWidth}</span> px) and{" "}
                <span className="font-bold">median height</span> (
                <span className="font-mono">{data.medianHeight}</span> px) of images in your
                dataset.
              </p>
            </div>
            <M3Select
              value={selectedSizeClass ?? "all"}
              onValueChange={(v) => setSelectedSizeClass(v === "all" ? null : v)}
              options={[
                { value: "all", label: "All Classes" },
                ...data.classes.map((cls) => ({ value: cls.name, label: cls.name })),
              ]}
            />
          </div>

          <div className="flex flex-col gap-6 p-4 lg:flex-row">
            <div className="flex flex-1 flex-col gap-4">
              <ScatterChart dataset={scatterChartRows} height={320} />
              <div className="rounded-lg border border-gray-200 p-3">
                <h3 className="mb-2 text-sm font-semibold text-foreground">Sizes</h3>
                <div className="flex flex-col gap-1">
                  {data.sizes.map((size) => (
                    <SizeStatItem
                      key={size.label}
                      label={size.label}
                      count={size.count}
                      percentage={size.percentage}
                    />
                  ))}
                </div>
              </div>
              <div className="rounded-lg border border-gray-200 p-3">
                <h3 className="mb-2 text-sm font-semibold text-foreground">Aspect Ratios</h3>
                <div className="flex flex-col gap-1">
                  {data.aspectRatios.map((ratio) => (
                    <SizeStatItem
                      key={ratio.label}
                      label={ratio.label}
                      count={ratio.count}
                      percentage={ratio.percentage}
                    />
                  ))}
                </div>
              </div>
            </div>
            <div className="flex min-h-100 flex-1 items-center justify-center rounded-lg border border-gray-200 bg-gray-50">
              <div className="flex flex-col items-center gap-3">
                <i className="far fa-images text-4xl text-muted-foreground/40" />
                <p className="max-w-xs text-center text-sm text-muted-foreground">
                  Click a node or drag over an area on the scatter plot to view the
                  corresponding image(s).
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* ─── 标注热力图 ─── */}
        <div className="rounded-lg border border-gray-200 bg-card">
          <div className="flex items-center justify-between border-b border-gray-200 p-4">
            <div>
              <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
                Annotation Heat Map
                <span className="inline-flex size-5 items-center justify-center rounded-full text-xs text-muted-foreground hover:text-foreground">
                  <i className="far fa-info-circle" />
                </span>
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Shows you where most of your annotations are. Color gradients signify the number
                of annotations per grid cell.
              </p>
            </div>
            <M3Select
              value={selectedSizeClass ?? "all"}
              onValueChange={(v) => setSelectedSizeClass(v === "all" ? null : v)}
              options={[
                { value: "all", label: "All Classes" },
                ...data.classes.map((cls) => ({ value: cls.name, label: cls.name })),
              ]}
            />
          </div>

          <div className="flex flex-col gap-6 p-4 lg:flex-row">
            <div className="flex flex-1 flex-col gap-4">
              <HeatmapChart dataset={heatmapChartRows} height={320} />
              {!dataset ? (
                <p className="text-center text-xs text-muted-foreground">
                  未加载数据集，无法计算热力图
                </p>
              ) : heatmapChartRows.length === 0 ? (
                <p className="text-center text-xs text-muted-foreground">
                  当前筛选下暂无标注，请完成标注后刷新
                </p>
              ) : null}
              <div className="rounded-lg border border-gray-200 p-3">
                <div className="mb-2 text-center text-sm font-semibold">
                  Legend (# of Annotations Per Grid)
                </div>
                <div className="relative flex h-4 justify-between">
                  {heatmapData
                    ? [
                        `Min (${heatmapData.legend.min})`,
                        `Q1 (${Math.round(heatmapData.legend.q1)})`,
                        `Median (${Math.round(heatmapData.legend.median)})`,
                        `Q3 (${Math.round(heatmapData.legend.q3)})`,
                        `Max (${heatmapData.legend.max})`,
                      ].map((label, i) => (
                        <span
                          key={label}
                          className="absolute text-xs text-muted-foreground"
                          style={{ left: `${i * 25}%` }}
                        >
                          {label}
                        </span>
                      ))
                    : null}
                </div>
                <div
                  className="mt-6 h-5 rounded-sm"
                  style={{
                    background:
                      "linear-gradient(90deg, rgb(255, 255, 255) 0%, rgb(173, 216, 230) 25%, rgb(48, 132, 206) 50%, rgb(255, 127, 14) 75%, rgb(214, 39, 40) 100%)",
                  }}
                />
              </div>
              <div className="flex items-center gap-4">
                <M3Select
                  value={heatmapGridSize}
                  onValueChange={setHeatmapGridSize}
                  options={[
                    { value: "25x25", label: "25 x 25" },
                    { value: "50x50", label: "50 x 50" },
                    { value: "100x100", label: "100 x 100" },
                  ]}
                />
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Checkbox id="analytics-show-boxes" disabled />
                  <label htmlFor="analytics-show-boxes">Show Boxes</label>
                </div>
              </div>
            </div>
            <div className="flex min-h-100 flex-1 items-center justify-center rounded-lg border border-gray-200 bg-gray-50">
              <div className="flex flex-col items-center gap-3">
                <i className="far fa-images text-4xl text-muted-foreground/40" />
                <p className="max-w-xs text-center text-sm text-muted-foreground">
                  Drag over an area on the heat map plot to view the corresponding image(s).
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* ─── 对象数量直方图 ─── */}
        <div className="rounded-lg border border-gray-200 bg-card">
          <div className="flex items-center justify-between border-b border-gray-200 p-4">
            <div>
              <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
                Histogram of Object Count by Image
                <span className="inline-flex size-5 items-center justify-center rounded-full text-xs text-muted-foreground hover:text-foreground">
                  <i className="far fa-info-circle" />
                </span>
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Overview of how many classes are annotated in each image in your dataset.
              </p>
            </div>
            <M3Select
              value={selectedSizeClass ?? "all"}
              onValueChange={(v) => setSelectedSizeClass(v === "all" ? null : v)}
              options={[
                { value: "all", label: "All Classes" },
                ...data.classes.map((cls) => ({ value: cls.name, label: cls.name })),
              ]}
            />
          </div>

          <div className="flex flex-col gap-6 p-4 lg:flex-row">
            <div className="flex-1">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-sm font-medium text-foreground">Frequency</span>
                <span className="text-xs text-muted-foreground">Annotation Count</span>
              </div>
              <BarChart
                dataset={histogramChartRows}
                xAxisKey="bucket"
                series={[{ dataKey: "frequency", label: "Frequency" }]}
                height={200}
              />
            </div>
            <div className="flex min-h-75 flex-1 items-center justify-center rounded-lg border border-gray-200 bg-gray-50">
              <div className="flex flex-col items-center gap-3">
                <i className="far fa-images text-4xl text-muted-foreground/40" />
                <p className="max-w-xs text-center text-sm text-muted-foreground">
                  Click a bar on the histogram to view the corresponding image(s).
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </ScrollArea>
  );
}
