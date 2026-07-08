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
  /** Grid size (e.g. 50 = 50x50) — used as a display hint */
  gridSize?: number;
  /** Called when user drag-selects cells on the heatmap */
  onBrushSelect?: (cells: HeatmapChartRow[]) => void;
  className?: string;
};

const HEATMAP_COLORS = [
  "#ffffff",
  "#add8e6",
  "#3084ce",
  "#ff7f0e",
  "#d62728",
];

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

    const plot = new Heatmap(el, {
      data: [...dataset],
      xField: "x",
      yField: "y",
      colorField: "value",
      height,
      color: HEATMAP_COLORS,
      legend: false,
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

    // Brush selection event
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
