import type { LabelStudioPolygonResult } from "@/lib/previewAnnotations";

export type AnnotationBoxShape = {
  type: "box";
  id: string;
  label: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
};

export type AnnotationPolygonShape = {
  type: "polygon";
  id: string;
  label: string;
  points: Array<{ x: number; y: number }>;
  color: string;
};

export type AnnotationShape = AnnotationBoxShape | AnnotationPolygonShape;

export type ImageAnnotationView = {
  width: number;
  height: number;
  shapes: AnnotationShape[];
};

const LABEL_COLORS = [
  "#2563eb",
  "#dc2626",
  "#16a34a",
  "#ca8a04",
  "#9333ea",
  "#0891b2",
  "#ea580c",
  "#be185d",
];

function colorForLabel(label: string): string {
  let hash = 0;
  for (let i = 0; i < label.length; i += 1) {
    hash = (hash + label.charCodeAt(i)) % LABEL_COLORS.length;
  }
  return LABEL_COLORS[hash] ?? LABEL_COLORS[0]!;
}

function readLabel(value: Record<string, unknown>): string {
  const direct = value.label;
  if (typeof direct === "string" && direct) return direct;
  const rectangle = value.rectanglelabels;
  if (Array.isArray(rectangle) && typeof rectangle[0] === "string") return rectangle[0];
  const polygon = value.polygonlabels;
  if (Array.isArray(polygon) && typeof polygon[0] === "string") return polygon[0];
  return "object";
}

function isPlaceholderAnnotationSize(width: number, height: number): boolean {
  return width > 0 && height > 0 && width <= 1 && height <= 1;
}

function coordLooksNormalized(value: number): boolean {
  return value >= 0 && value <= 1.001;
}

function boxCoordsLookNormalized(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): boolean {
  return [x1, y1, x2, y2].every(coordLooksNormalized);
}

/** 标注 JSON 中记录的坐标参考尺寸（用于解析归一化/百分比坐标） */
function resolveSourceDimensions(
  data: Record<string, unknown>,
  fallbackSize?: { width: number; height: number },
): { width: number; height: number } | null {
  const rawWidth = typeof data.width === "number" ? data.width : 0;
  const rawHeight = typeof data.height === "number" ? data.height : 0;

  if (isPlaceholderAnnotationSize(rawWidth, rawHeight)) {
    if (fallbackSize && fallbackSize.width > 0 && fallbackSize.height > 0) {
      return { width: fallbackSize.width, height: fallbackSize.height };
    }
    return null;
  }

  if (rawWidth > 0 && rawHeight > 0) {
    return { width: rawWidth, height: rawHeight };
  }

  if (fallbackSize && fallbackSize.width > 0 && fallbackSize.height > 0) {
    return { width: fallbackSize.width, height: fallbackSize.height };
  }

  return null;
}

/** 叠加层 viewBox 应对齐的实际图片像素尺寸 */
function resolveTargetDimensions(
  source: { width: number; height: number },
  fallbackSize?: { width: number; height: number },
): { width: number; height: number } {
  if (fallbackSize && fallbackSize.width > 0 && fallbackSize.height > 0) {
    return { width: fallbackSize.width, height: fallbackSize.height };
  }
  return source;
}

export function scaleAnnotationView(
  view: ImageAnnotationView,
  targetWidth: number,
  targetHeight: number,
): ImageAnnotationView {
  if (view.width === targetWidth && view.height === targetHeight) return view;
  if (!view.width || !view.height) {
    return { ...view, width: targetWidth, height: targetHeight };
  }

  const sx = targetWidth / view.width;
  const sy = targetHeight / view.height;

  return {
    width: targetWidth,
    height: targetHeight,
    shapes: view.shapes.map((shape) => {
      if (shape.type === "box") {
        return {
          ...shape,
          x1: shape.x1 * sx,
          y1: shape.y1 * sy,
          x2: shape.x2 * sx,
          y2: shape.y2 * sy,
        };
      }
      return {
        ...shape,
        points: shape.points.map((p) => ({ x: p.x * sx, y: p.y * sy })),
      };
    }),
  };
}

function toPixelBox(
  value: Record<string, unknown>,
  width: number,
  height: number,
): { x1: number; y1: number; x2: number; y2: number } | null {
  if (
    typeof value.x1 === "number" &&
    typeof value.y1 === "number" &&
    typeof value.x2 === "number" &&
    typeof value.y2 === "number"
  ) {
    if (boxCoordsLookNormalized(value.x1, value.y1, value.x2, value.y2)) {
      return {
        x1: value.x1 * width,
        y1: value.y1 * height,
        x2: value.x2 * width,
        y2: value.y2 * height,
      };
    }
    return { x1: value.x1, y1: value.y1, x2: value.x2, y2: value.y2 };
  }

  const x = value.x;
  const y = value.y;
  const w = value.width;
  const h = value.height;
  if (
    typeof x !== "number" ||
    typeof y !== "number" ||
    typeof w !== "number" ||
    typeof h !== "number"
  ) {
    return null;
  }

  const isNormalized01 =
    x >= 0 &&
    y >= 0 &&
    w >= 0 &&
    h >= 0 &&
    x <= 1.001 &&
    y <= 1.001 &&
    w <= 1.001 &&
    h <= 1.001;
  if (isNormalized01) {
    const x1 = x * width;
    const y1 = y * height;
    return {
      x1,
      y1,
      x2: x1 + w * width,
      y2: y1 + h * height,
    };
  }

  const isPercent = x <= 100 && y <= 100 && w <= 100 && h <= 100;
  if (isPercent) {
    const x1 = (x / 100) * width;
    const y1 = (y / 100) * height;
    return {
      x1,
      y1,
      x2: x1 + (w / 100) * width,
      y2: y1 + (h / 100) * height,
    };
  }

  return { x1: x, y1: y, x2: x + w, y2: y + h };
}

function parseResultItems(
  items: unknown[],
  width: number,
  height: number,
): AnnotationShape[] {
  const shapes: AnnotationShape[] = [];

  items.forEach((raw, index) => {
    if (!raw || typeof raw !== "object") return;
    const item = raw as Record<string, unknown>;
    const type = item.type;
    const value = item.value;
    if (!value || typeof value !== "object") return;
    const valueObj = value as Record<string, unknown>;
    const label = readLabel(valueObj);
    const color = colorForLabel(label);
    const id = typeof item.id === "string" ? item.id : `shape-${index}`;

    if (type === "rectanglelabels") {
      const box = toPixelBox(valueObj, width, height);
      if (!box) return;
      shapes.push({
        type: "box",
        id,
        label,
        color,
        x1: Math.min(box.x1, box.x2),
        y1: Math.min(box.y1, box.y2),
        x2: Math.max(box.x1, box.x2),
        y2: Math.max(box.y1, box.y2),
      });
      return;
    }

    if (type === "polygonlabels") {
      const pointsRaw = valueObj.points;
      if (!Array.isArray(pointsRaw)) return;
      const points = pointsRaw
        .map((pt) => {
          if (!Array.isArray(pt) || pt.length < 2) return null;
          const pxRaw: unknown = pt[0];
          const pyRaw: unknown = pt[1];
          if (typeof pxRaw !== "number" || typeof pyRaw !== "number") return null;
          const px = pxRaw;
          const py = pyRaw;
          if (coordLooksNormalized(px) && coordLooksNormalized(py)) {
            return { x: px * width, y: py * height };
          }
          const isPercent = px <= 100 && py <= 100;
          return isPercent
            ? { x: (px / 100) * width, y: (py / 100) * height }
            : { x: px, y: py };
        })
        .filter((pt): pt is { x: number; y: number } => pt !== null);
      if (points.length < 3) return;
      shapes.push({ type: "polygon", id, label, color, points });
    }
  });

  return shapes;
}

export function parsePolygonResults(
  results: LabelStudioPolygonResult[],
  fallbackSize?: { width: number; height: number },
): ImageAnnotationView | null {
  if (results.length === 0) return null;
  const rawWidth = results[0]?.original_width ?? 0;
  const rawHeight = results[0]?.original_height ?? 0;
  const source =
    rawWidth > 0 && rawHeight > 0
      ? { width: rawWidth, height: rawHeight }
      : fallbackSize && fallbackSize.width > 0 && fallbackSize.height > 0
        ? { width: fallbackSize.width, height: fallbackSize.height }
        : null;
  if (!source) return null;

  const shapes: AnnotationShape[] = results.map((result, index) => {
    const label = result.value.polygonlabels?.[0] ?? "object";
    return {
      type: "polygon",
      id: result.id || `poly-${index}`,
      label,
      color: colorForLabel(label),
      points: result.value.points.map(([px, py]) => ({
        x: (px / 100) * source.width,
        y: (py / 100) * source.height,
      })),
    };
  });

  const view: ImageAnnotationView = { width: source.width, height: source.height, shapes };
  const target = resolveTargetDimensions(source, fallbackSize);
  return scaleAnnotationView(view, target.width, target.height);
}

export function parseAnnotationPayload(
  payload: unknown,
  fallbackSize?: { width: number; height: number },
): ImageAnnotationView | null {
  if (!payload) return null;

  if (Array.isArray(payload)) {
    return parsePolygonResults(payload as LabelStudioPolygonResult[], fallbackSize);
  }

  if (typeof payload !== "object") return null;
  const data = payload as Record<string, unknown>;
  const source = resolveSourceDimensions(data, fallbackSize);
  if (!source) return null;
  const result = data.result;
  if (!Array.isArray(result)) return null;

  const shapes = parseResultItems(result, source.width, source.height);
  if (shapes.length === 0) return null;

  const view: ImageAnnotationView = { width: source.width, height: source.height, shapes };
  const target = resolveTargetDimensions(source, fallbackSize);
  return scaleAnnotationView(view, target.width, target.height);
}
