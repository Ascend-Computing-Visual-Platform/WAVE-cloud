import type { LabelStudioPolygonResult } from "@/lib/previewAnnotations";
import type { ProjectDataset } from "../shared/projectDatasetStore";
import { listPolygonAnnotations } from "../shared/projectDatasetStore";

export type AnnotationHeatmapResult = {
  cells: Array<{ col: number; row: number; count: number }>;
  cols: number;
  rows: number;
  legend: { min: number; q1: number; median: number; q3: number; max: number };
};

export type DimensionScatterPoint = {
  width: number;
  height: number;
  imageId: string;
  imageName: string;
};

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  const a = sorted[base] ?? 0;
  const b = sorted[base + 1] ?? a;
  return a + rest * (b - a);
}

function polygonLabel(ann: LabelStudioPolygonResult): string {
  return ann.value.polygonlabels?.[0] ?? "unknown";
}

function polygonCentroidPx(
  ann: LabelStudioPolygonResult,
): { x: number; y: number } | null {
  const w = ann.original_width;
  const h = ann.original_height;
  const pts = ann.value.points;
  if (!w || !h || !pts?.length) return null;
  let sx = 0;
  let sy = 0;
  for (const [px, py] of pts) {
    sx += (px / 100) * w;
    sy += (py / 100) * h;
  }
  return { x: sx / pts.length, y: sy / pts.length };
}

function matchesClassFilter(label: string, classFilter: string | null): boolean {
  return !classFilter || label === classFilter;
}

export function buildAnnotationHeatmap(
  dataset: ProjectDataset,
  classFilter: string | null,
  cols: number,
  rows: number,
): AnnotationHeatmapResult | null {
  const grid = new Map<string, number>();
  let hasAnnotation = false;

  for (const img of dataset.images) {
    const annotations = listPolygonAnnotations(dataset.annotationsByImageId[img.id]);
    for (const ann of annotations) {
      if (!matchesClassFilter(polygonLabel(ann), classFilter)) continue;
      const center = polygonCentroidPx(ann);
      if (!center) continue;
      hasAnnotation = true;
      const w = ann.original_width;
      const h = ann.original_height;
      const col = Math.min(cols - 1, Math.max(0, Math.floor((center.x / w) * cols)));
      const row = Math.min(rows - 1, Math.max(0, Math.floor((center.y / h) * rows)));
      const key = `${col},${row}`;
      grid.set(key, (grid.get(key) ?? 0) + 1);
    }
  }

  if (!hasAnnotation) return null;

  const cells = [...grid.entries()].map(([key, count]) => {
    const [col, row] = key.split(",").map((n) => parseInt(n, 10));
    return { col: col!, row: row!, count };
  });

  const counts = cells.map((c) => c.count).sort((a, b) => a - b);
  return {
    cells,
    cols,
    rows,
    legend: {
      min: counts[0] ?? 0,
      q1: quantile(counts, 0.25),
      median: quantile(counts, 0.5),
      q3: quantile(counts, 0.75),
      max: counts[counts.length - 1] ?? 0,
    },
  };
}

export function buildDimensionScatter(
  dataset: ProjectDataset,
  classFilter: string | null,
): DimensionScatterPoint[] {
  const points: DimensionScatterPoint[] = [];

  for (const img of dataset.images) {
    const annotations = listPolygonAnnotations(dataset.annotationsByImageId[img.id]);
    const filtered = classFilter
      ? annotations.filter((a) => matchesClassFilter(polygonLabel(a), classFilter))
      : annotations;
    const ref = filtered[0] ?? annotations[0];
    if (!ref?.original_width || !ref?.original_height) continue;
    if (classFilter && filtered.length === 0) continue;
    points.push({
      width: ref.original_width,
      height: ref.original_height,
      imageId: img.id,
      imageName: img.name,
    });
  }

  return points;
}

export function heatmapToChartRows(
  data: AnnotationHeatmapResult,
): Array<{ x: string; y: string; value: number }> {
  return data.cells.map((cell) => ({
    x: String(cell.col),
    y: String(cell.row),
    value: cell.count,
  }));
}

export function scatterToChartRows(
  points: DimensionScatterPoint[],
): Array<{ width: number; height: number }> {
  return points.map((p) => ({ width: p.width, height: p.height }));
}
