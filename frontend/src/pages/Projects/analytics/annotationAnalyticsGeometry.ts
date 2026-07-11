import type { LabelStudioPolygonResult } from "@/lib/previewAnnotations";
import type { ProjectDataset } from "../shared/projectDatasetStore";
import { listPolygonAnnotations } from "../shared/projectDatasetStore";

export type AnnotationHeatmapResult = {
  cells: Array<{ col: number; row: number; count: number }>;
  cols: number;
  rows: number;
  legend: { min: number; q1: number; median: number; q3: number; max: number };
  /** API-provided cell→image mapping (undefined when built client-side). */
  cellImageMap?: Record<string, string[]>;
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

function matchesClassFilter(label: string, classFilter: string | null): boolean {
  return !classFilter || label === classFilter;
}

/**
 * Convert a polygon annotation's bounding box to a set of grid cell keys ("col,row").
 * Returns all cells that the annotation's bounding rect overlaps, so a large
 * annotation contributes to many cells — producing visible hot zones instead of
 * isolated dots.
 */
function polygonBboxCells(
  ann: LabelStudioPolygonResult,
  cols: number,
  rows: number,
): string[] {
  const w = ann.original_width;
  const h = ann.original_height;
  const pts = ann.value.points;
  if (!w || !h || !pts?.length) return [];

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [px, py] of pts) {
    const x = (px / 100) * w;
    const y = (py / 100) * h;
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }

  const colMin = Math.max(0, Math.floor((minX / w) * cols));
  const colMax = Math.min(cols - 1, Math.floor((maxX / w) * cols));
  const rowMin = Math.max(0, Math.floor((minY / h) * rows));
  const rowMax = Math.min(rows - 1, Math.floor((maxY / h) * rows));

  const cells: string[] = [];
  for (let col = colMin; col <= colMax; col++) {
    for (let row = rowMin; row <= rowMax; row++) {
      cells.push(`${col},${row}`);
    }
  }
  return cells;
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
      // Count every grid cell the annotation's bounding box covers,
      // so large annotations create visible hot zones.
      const cells = polygonBboxCells(ann, cols, rows);
      if (cells.length === 0) continue;
      hasAnnotation = true;
      for (const key of cells) {
        grid.set(key, (grid.get(key) ?? 0) + 1);
      }
    }
  }

  if (!hasAnnotation) return null;

  const cellEntries = [...grid.entries()].map(([key, count]) => {
    const [col, row] = key.split(",").map((n) => parseInt(n, 10));
    return { col: col!, row: row!, count };
  });

  const counts = cellEntries.map((c) => c.count).sort((a, b) => a - b);
  return {
    cells: cellEntries,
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

/**
 * Build a mapping from heatmap cell key ("col,row") to image IDs.
 * An image is included in every cell that any of its annotations' bounding
 * boxes cover, matching the area-based logic of buildAnnotationHeatmap.
 */
export function buildCellImageMap(
  dataset: ProjectDataset,
  classFilter: string | null,
  cols: number,
  rows: number,
): Record<string, string[]> {
  const map: Record<string, string[]> = {};

  for (const img of dataset.images) {
    const annotations = listPolygonAnnotations(dataset.annotationsByImageId[img.id]);
    const cellSet = new Set<string>();

    for (const ann of annotations) {
      if (!matchesClassFilter(polygonLabel(ann), classFilter)) continue;
      const cells = polygonBboxCells(ann, cols, rows);
      for (const key of cells) {
        cellSet.add(key);
      }
    }

    for (const key of cellSet) {
      (map[key] ??= []).push(img.id);
    }
  }

  return map;
}
