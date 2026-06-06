import { useEffect, useId, useRef } from "react";
import { Line } from "@antv/g2plot";
import { cn } from "@/lib/utils";
import type { ChartCommonProps } from "./types";
import { resolveCssColor } from "./resolveCssColor";

export function LineChart<T extends Record<string, unknown>>({
  dataset,
  xAxisKey,
  series,
  height = 280,
  className,
}: ChartCommonProps<T>) {
  const id = useId().replace(/:/g, "");
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || dataset.length === 0) return;

    const data = dataset.flatMap((row) =>
      series.map((s) => ({
        [xAxisKey]: row[xAxisKey],
        value: Number(row[s.dataKey]) || 0,
        category: s.label ?? s.dataKey,
      })),
    );

    const resolvedColor = resolveCssColor("var(--primary)");
    const plot = new Line(el, {
      data,
      xField: xAxisKey,
      yField: "value",
      seriesField: series.length > 1 ? "category" : undefined,
      height,
      color: series.length > 1 ? undefined : resolvedColor,
      smooth: true,
      legend: series.length > 1 ? { position: "top" } : false,
      theme: {
        styleSheet: {
          brandColor: resolvedColor,
          backgroundColor: "transparent",
        },
      },
    });
    plot.render();
    return () => plot.destroy();
  }, [dataset, xAxisKey, series, height, id]);

  return (
    <div
      ref={containerRef}
      className={cn("w-full", className)}
      style={{ height }}
      role="img"
      aria-label="折线图"
    />
  );
}
