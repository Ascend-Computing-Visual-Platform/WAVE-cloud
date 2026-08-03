import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Heatmap } from "@antv/g2plot";
import { cn } from "@/lib/utils";

export type HeatmapChartRow = {
  x: string;
  y: string;
  value: number;
};

export type HeatmapChartProps = {
  dataset: readonly HeatmapChartRow[];
  /** Number of grid columns (required for accurate pixel→cell mapping). */
  cols: number;
  /** Number of grid rows (required for accurate pixel→cell mapping). */
  rows: number;
  height?: number;
  onBrushSelect?: (cells: HeatmapChartRow[]) => void;
  className?: string;
};

/** White (0) → light blue → medium blue → orange → red (high) */
const HEATMAP_COLORS = ["#f7fbff", "#c6dbef", "#6baed6", "#fdae61", "#d73027"];

/**
 * Custom brush selection state managed outside G2's interaction system.
 * We draw a semi-transparent overlay rect on top of the heatmap instead of
 * using G2's built-in brush, which zooms into the filtered region.
 */
interface BrushState {
  /** Whether we are currently dragging a brush rectangle. */
  active: boolean;
  /** Start coordinates in pixels relative to the chart container. */
  startX: number;
  startY: number;
  /** Current end coordinates (updated on mousemove). */
  endX: number;
  endY: number;
}

export function HeatmapChart({
  dataset,
  cols,
  rows,
  height = 320,
  onBrushSelect,
  className,
}: HeatmapChartProps) {
  const id = useId().replace(/:/g, "");
  const containerRef = useRef<HTMLDivElement>(null);
  const plotRef = useRef<Heatmap | null>(null);
  const [brush, setBrush] = useState<BrushState | null>(null);
  const { t } = useTranslation("projects");

  // ── G2Plot Heatmap ──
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
      xAxis: {
        label: null,
        grid: null,
        tickLine: null,
        line: null,
      },
      yAxis: {
        label: null,
        grid: null,
        tickLine: null,
        line: null,
        // @ts-expect-error — `reverse` is a G2 scale option, not in G2Plot's AxisCfg types.
        // Needed so row 0 renders at the top, matching the brush pixel→cell mapping.
        reverse: true,
      },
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
      // No built-in brush — we handle selection ourselves with an HTML overlay
      theme: {
        styleSheet: {
          backgroundColor: "transparent",
        },
      },
    });
    plot.render();
    plotRef.current = plot;

    return () => {
      plot.destroy();
      plotRef.current = null;
    };
  }, [dataset, height, id]);

  // ── Custom brush via HTML overlay (avoids G2 brush-induced zoom) ──

  // Track grid dimensions in a ref so mouse handlers always read the latest values
  const gridRef = useRef({ cols, rows, dataset });
  useEffect(() => {
    gridRef.current = { cols, rows, dataset };
  });

  const finishBrush = useCallback(
    (endX: number, endY: number, containerRect: DOMRect) => {
      setBrush((prev) => {
        if (!prev?.active || !onBrushSelect) return null;

        const minX = Math.min(prev.startX, endX);
        const maxX = Math.max(prev.startX, endX);
        const minY = Math.min(prev.startY, endY);
        const maxY = Math.max(prev.startY, endY);

        const w = containerRect.width;
        const h = containerRect.height;
        const { cols, rows, dataset: ds } = gridRef.current;

        if (w > 0 && h > 0 && (maxX - minX) > 5 && (maxY - minY) > 5) {
          const colMin = Math.max(0, Math.floor((minX / w) * cols));
          const colMax = Math.min(cols - 1, Math.floor((maxX / w) * cols));
          const rowMin = Math.max(0, Math.floor((minY / h) * rows));
          const rowMax = Math.min(rows - 1, Math.floor((maxY / h) * rows));

          const selected: HeatmapChartRow[] = [];
          for (const d of ds) {
            const col = Number(d.x);
            const row = Number(d.y);
            if (col >= colMin && col <= colMax && row >= rowMin && row <= rowMax) {
              selected.push(d);
            }
          }
          onBrushSelect(selected);
        }

        return null;
      });
    },
    [onBrushSelect],
  );

  // Document-level mouseup to catch drag-end outside the container
  useEffect(() => {
    if (!brush?.active) return;
    const handleDocMouseUp = (e: MouseEvent) => {
      const el = containerRef.current?.parentElement;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      finishBrush(e.clientX - rect.left, e.clientY - rect.top, rect);
    };
    document.addEventListener("mouseup", handleDocMouseUp);
    return () => document.removeEventListener("mouseup", handleDocMouseUp);
  }, [brush?.active, finishBrush]);

  const handleMouseDown = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!onBrushSelect || dataset.length === 0) return;
      const rect = e.currentTarget.getBoundingClientRect();
      setBrush({
        active: true,
        startX: e.clientX - rect.left,
        startY: e.clientY - rect.top,
        endX: e.clientX - rect.left,
        endY: e.clientY - rect.top,
      });
    },
    [onBrushSelect, dataset.length],
  );

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!brush?.active) return;
      const rect = e.currentTarget.getBoundingClientRect();
      setBrush((prev) =>
        prev
          ? { ...prev, endX: e.clientX - rect.left, endY: e.clientY - rect.top }
          : null,
      );
    },
    [brush?.active],
  );

  const handleMouseUp = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!brush?.active) return;
      const rect = e.currentTarget.getBoundingClientRect();
      finishBrush(e.clientX - rect.left, e.clientY - rect.top, rect);
    },
    [brush?.active, finishBrush],
  );

  if (dataset.length === 0) {
    return (
      <div
        className={cn(
          "flex items-center justify-center rounded-lg border border-[var(--outline-variant)] bg-muted text-sm text-muted-foreground",
          className,
        )}
        style={{ height }}
      >
        {t("charts.noAnnotationData")}
      </div>
    );
  }

  // Brush overlay rectangle in pixel coordinates
  const brushRectStyle: React.CSSProperties | undefined =
    brush?.active
      ? {
          position: "absolute",
          left: Math.min(brush.startX, brush.endX),
          top: Math.min(brush.startY, brush.endY),
          width: Math.abs(brush.endX - brush.startX),
          height: Math.abs(brush.endY - brush.startY),
          background: "rgba(59, 130, 246, 0.15)",
          border: "1px solid rgba(59, 130, 246, 0.5)",
          pointerEvents: "none",
        }
      : undefined;

  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- heatmap brush selection
    <div
      style={{ position: "relative", height, width: "100%" }}
      className={cn(className)}
      role="application"
      aria-label={t("charts.heatmapAria")}
      onMouseDown={onBrushSelect ? handleMouseDown : undefined}
      onMouseMove={onBrushSelect ? handleMouseMove : undefined}
      onMouseUp={onBrushSelect ? handleMouseUp : undefined}
      onMouseLeave={onBrushSelect ? () => setBrush(null) : undefined}
    >
      <div ref={containerRef} style={{ height: "100%", width: "100%" }} />
      {/* Selection rect rendered on a pointer-events-none layer so G2 tooltips still work */}
      <div style={{ position: "absolute", inset: 0, pointerEvents: "none", zIndex: 10 }}>
        {brushRectStyle && <div style={brushRectStyle} />}
      </div>
    </div>
  );
}
