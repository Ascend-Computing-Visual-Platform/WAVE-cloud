import { useEffect, useId, useRef } from "react";
import { Scatter } from "@antv/g2plot";
import { cn } from "@/lib/utils";
import { resolveCssColor } from "./resolveCssColor";

export type ScatterChartRow = {
  width: number;
  height: number;
};

export type ScatterChartProps = {
  dataset: readonly ScatterChartRow[];
  xField?: string;
  yField?: string;
  color?: string;
  height?: number;
  className?: string;
};

export function ScatterChart({
  dataset,
  xField = "width",
  yField = "height",
  color = "var(--primary)",
  height = 320,
  className,
}: ScatterChartProps) {
  const id = useId().replace(/:/g, "");
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || dataset.length === 0) return;

    const resolvedColor = resolveCssColor(color);
    const plot = new Scatter(el, {
      data: [...dataset],
      xField,
      yField,
      height,
      color: resolvedColor,
      size: 4,
      theme: {
        styleSheet: {
          brandColor: resolvedColor,
          backgroundColor: "transparent",
        },
      },
    });
    plot.render();
    return () => plot.destroy();
  }, [dataset, xField, yField, color, height, id]);

  if (dataset.length === 0) {
    return (
      <div
        className={cn(
          "flex items-center justify-center rounded-lg border border-gray-200 bg-gray-50 text-sm text-muted-foreground",
          className,
        )}
        style={{ height }}
      >
        暂无尺寸分布数据
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={cn("w-full", className)}
      style={{ height }}
      role="img"
      aria-label="尺寸散点图"
    />
  );
}
