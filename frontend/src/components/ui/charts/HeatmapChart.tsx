import { useEffect, useId, useRef } from "react";
import { Heatmap } from "@antv/g2plot";
import { cn } from "@/lib/utils";

export type HeatmapChartRow = {
  x: string;
  y: string;
  value: number;
};

export type HeatmapChartProps = {
  dataset: readonly HeatmapChartRow[];
  height?: number;
  gridSize?: number;
  onBrushSelect?: (cells: HeatmapChartRow[]) => void;
  className?: string;
};

/** White (0) → light blue → medium blue → orange → red (high) */
const HEATMAP_COLORS = ["#f7fbff", "#c6dbef", "#6baed6", "#fdae61", "#d73027"];

export function HeatmapChart({
  dataset,
  height = 320,
  onBrushSelect,
  className,
}: HeatmapChartProps) {
  const id = useId().replace(/:/g, "");
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || dataset.length === 0) return;

    // Build lookup for real (untransformed) values
    const realValueMap = new Map<string, number>();
    for (const d of dataset) {
      realValueMap.set(`${d.x},${d.y}`, d.value);
    }

    // log1p for smooth color distribution; keep real values for tooltip
    const logData = dataset.map((d) => ({
      x: d.x,
      y: d.y,
      value: Math.log1p(d.value),
      _real: d.value,
    }));

    const plot = new Heatmap(el, {
      data: logData,
      xField: "x",
      yField: "y",
      colorField: "value",
      height,
      color: HEATMAP_COLORS,
      legend: false,
      tooltip: {
        fields: ["x", "y"],
        formatter: (datum: Record<string, unknown>) => {
          const real = realValueMap.get(`${String(datum["x"])},${String(datum["y"])}`) ?? 0;
          return {
            name: "count",
            value: real,
          };
        },
      },
      interactions: onBrushSelect
        ? [{ type: "brush", cfg: { enabled: true } }]
        : undefined,
      theme: {
        styleSheet: {
          backgroundColor: "transparent",
        },
      },
    });
    plot.render();

    if (onBrushSelect) {
      plot.on("brush:filter", (ev: unknown) => {
        const selected = (ev as { data?: HeatmapChartRow[] })?.data ?? [];
        onBrushSelect(selected);
      });
    }

    return () => plot.destroy();
  }, [dataset, height, onBrushSelect, id]);

  if (dataset.length === 0) {
    return (
      <div
        className={cn(
          "flex items-center justify-center rounded-lg border border-[var(--outline-variant)] bg-muted text-sm text-muted-foreground",
          className,
        )}
        style={{ height }}
      >
        暂无标注分布数据
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={cn("w-full", className)}
      style={{ height }}
      role="img"
      aria-label="标注热力图"
    />
  );
}
