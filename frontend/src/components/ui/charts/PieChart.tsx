import { useEffect, useId, useRef } from "react";
import { Pie } from "@antv/g2plot";
import { cn } from "@/lib/utils";
import { resolveCssColor } from "./resolveCssColor";

export type PieChartProps<T extends Record<string, unknown>> = {
  dataset: readonly T[];
  angleKey: keyof T & string;
  colorKey: keyof T & string;
  height?: number;
  className?: string;
};

export function PieChart<T extends Record<string, unknown>>({
  dataset,
  angleKey,
  colorKey,
  height = 280,
  className,
}: PieChartProps<T>) {
  const id = useId().replace(/:/g, "");
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || dataset.length === 0) return;

    const resolvedColor = resolveCssColor("var(--primary)");
    const plot = new Pie(el, {
      data: [...dataset],
      angleField: angleKey,
      colorField: colorKey,
      radius: 0.9,
      innerRadius: 0.5,
      height,
      legend: { position: "bottom" },
      theme: {
        styleSheet: {
          brandColor: resolvedColor,
          backgroundColor: "transparent",
        },
      },
    });
    plot.render();
    return () => plot.destroy();
  }, [dataset, angleKey, colorKey, height, id]);

  return (
    <div
      ref={containerRef}
      className={cn("w-full", className)}
      style={{ height }}
      role="img"
      aria-label="饼图"
    />
  );
}
