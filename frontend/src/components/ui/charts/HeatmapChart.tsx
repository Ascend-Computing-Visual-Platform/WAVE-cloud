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
  className?: string;
};

export function HeatmapChart({ dataset, height = 320, className }: HeatmapChartProps) {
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
      legend: { position: "bottom" },
      theme: {
        styleSheet: {
          brandColor: "var(--primary)",
          backgroundColor: "transparent",
        },
      },
    });
    plot.render();
    return () => plot.destroy();
  }, [dataset, height, id]);

  if (dataset.length === 0) {
    return (
      <div
        className={cn(
          "flex items-center justify-center rounded-lg border border-gray-200 bg-gray-50 text-sm text-muted-foreground",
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
