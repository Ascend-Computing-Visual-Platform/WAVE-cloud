import { useEffect, useId, useRef } from "react";
import { Column } from "@antv/g2plot";
import { cn } from "@/lib/utils";
import type { ChartCommonProps } from "./types";

export function BarChart<T extends Record<string, unknown>>({
  dataset,
  xAxisKey,
  series,
  height = 280,
  className,
}: ChartCommonProps<T>) {
  const id = useId().replace(/:/g, "");
  const containerRef = useRef<HTMLDivElement>(null);
  const primarySeries = series[0];

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !primarySeries || dataset.length === 0) return;

    const plot = new Column(el, {
      data: [...dataset],
      xField: xAxisKey,
      yField: primarySeries.dataKey,
      height,
      columnStyle: { radius: [4, 4, 0, 0] },
      theme: {
        styleSheet: {
          brandColor: "var(--primary)",
          backgroundColor: "transparent",
        },
      },
    });
    plot.render();
    return () => plot.destroy();
  }, [dataset, xAxisKey, primarySeries, height, id]);

  return (
    <div
      ref={containerRef}
      className={cn("w-full", className)}
      style={{ height }}
      role="img"
      aria-label="柱状图"
    />
  );
}
