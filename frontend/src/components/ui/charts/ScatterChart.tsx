import { useEffect, useId, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Scatter } from "@antv/g2plot";
import { cn } from "@/lib/utils";
import { resolveCssColor } from "./resolveCssColor";

export type ScatterChartRow = {
  width: number;
  height: number;
  imageId?: string;
  imageName?: string;
  split?: string;
};

export type ScatterChartProps = {
  dataset: readonly ScatterChartRow[];
  xField?: string;
  yField?: string;
  color?: string;
  height?: number;
  /** Median reference lines (px) */
  medianWidth?: number;
  medianHeight?: number;
  /** Called when user clicks a single point */
  onPointClick?: (row: ScatterChartRow) => void;
  /** Called when user drag-selects a region (returns matching rows) */
  onBrushSelect?: (rows: ScatterChartRow[]) => void;
  className?: string;
};

export function ScatterChart({
  dataset,
  xField = "width",
  yField = "height",
  color = "var(--primary)",
  height = 320,
  medianWidth,
  medianHeight,
  onPointClick,
  onBrushSelect,
  className,
}: ScatterChartProps) {
  const id = useId().replace(/:/g, "");
  const containerRef = useRef<HTMLDivElement>(null);
  const { t } = useTranslation("projects");

  useEffect(() => {
    const el = containerRef.current;
    if (!el || dataset.length === 0) return;

    const resolvedColor = resolveCssColor(color);

    // Add annotations for median lines
    const annotations: Array<{
      type: "line";
      start: [string | number, string | number];
      end: [string | number, string | number];
      style: { stroke: string; lineDash: number[]; lineWidth: number };
    }> = [];

    if (typeof medianWidth === "number" && medianWidth > 0) {
      annotations.push({
        type: "line",
        start: [String(medianWidth), "min"],
        end: [String(medianWidth), "max"],
        style: { stroke: "#9CA3AF", lineDash: [4, 4], lineWidth: 1 },
      });
    }
    if (typeof medianHeight === "number" && medianHeight > 0) {
      annotations.push({
        type: "line",
        start: ["min", String(medianHeight)],
        end: ["max", String(medianHeight)],
        style: { stroke: "#9CA3AF", lineDash: [4, 4], lineWidth: 1 },
      });
    }

    const plot = new Scatter(el, {
      data: [...dataset],
      xField,
      yField,
      height,
      color: resolvedColor,
      size: 5,
      shape: "circle",
      annotations: annotations.length > 0 ? annotations : undefined,
      interactions: onBrushSelect
        ? [{ type: "brush", cfg: { enabled: true } }]
        : undefined,
      theme: {
        styleSheet: {
          brandColor: resolvedColor,
          backgroundColor: "transparent",
        },
      },
    });

    plot.render();

    // Click event on individual points
    if (onPointClick) {
      plot.on("element:click", (ev: { data?: { data?: ScatterChartRow } }) => {
        const row = ev.data?.data;
        if (row) onPointClick(row);
      });
    }

    // Brush selection event
    if (onBrushSelect) {
      plot.on("brush:filter", (ev: unknown) => {
        const selected = (ev as { data?: ScatterChartRow[] })?.data ?? [];
        onBrushSelect(selected);
      });
    }

    return () => plot.destroy();
  }, [dataset, xField, yField, color, height, medianWidth, medianHeight, onPointClick, onBrushSelect, id]);

  if (dataset.length === 0) {
    return (
      <div
        className={cn(
          "flex items-center justify-center rounded-lg border border-[var(--outline-variant)] bg-muted text-sm text-muted-foreground",
          className,
        )}
        style={{ height }}
      >
        {t("charts.noSizeData")}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={cn("w-full overflow-hidden", className)}
      style={{ height }}
      role="img"
      aria-label={t("charts.scatterAria")}
    />
  );
}
