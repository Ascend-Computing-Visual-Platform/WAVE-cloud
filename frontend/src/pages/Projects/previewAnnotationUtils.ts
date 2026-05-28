export type ModeTool = "move" | "pan" | "polygon";

export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CompletedPolygon {
  id: string;
  points: Point[];
  labelName: string;
  labelColor: string;
}

export type ResizeHandle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";

export type ImageStatus = "idle" | "loading" | "loaded" | "error" | "timeout";

export const MIN_BBOX_SIZE = 8;
export const HANDLE_VISUAL = 7;
export const HANDLE_HIT = 12;
export const CLOSE_THRESHOLD = 12;
export const ZOOM_STEP = 1.25;
export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 10;

export const HANDLE_CURSORS: Record<ResizeHandle, string> = {
  nw: "nwse-resize",
  n: "ns-resize",
  ne: "nesw-resize",
  e: "ew-resize",
  se: "nwse-resize",
  s: "ns-resize",
  sw: "nesw-resize",
  w: "ew-resize",
};

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function pointsToString(pts: Point[]): string {
  return pts.map((p) => `${p.x},${p.y}`).join(" ");
}

export function generateId(): string {
  return `poly-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function getPolygonBounds(points: Point[]): Rect {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

export function normalizeRect(a: Point, b: Point): Rect {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    w: Math.abs(a.x - b.x),
    h: Math.abs(a.y - b.y),
  };
}

export function rectsIntersect(a: Rect, b: Rect): boolean {
  return !(a.x + a.w < b.x || b.x + b.w < a.x || a.y + a.h < b.y || b.y + b.h < a.y);
}

export function getHandlePositions(bounds: Rect): { handle: ResizeHandle; x: number; y: number }[] {
  const { x, y, w, h } = bounds;
  const cx = x + w / 2;
  const cy = y + h / 2;
  return [
    { handle: "nw", x, y },
    { handle: "n", x: cx, y },
    { handle: "ne", x: x + w, y },
    { handle: "e", x: x + w, y: cy },
    { handle: "se", x: x + w, y: y + h },
    { handle: "s", x: cx, y: y + h },
    { handle: "sw", x, y: y + h },
    { handle: "w", x, y: cy },
  ];
}

export function findHandleAtPoint(pt: Point, bounds: Rect, hitSize = HANDLE_HIT): ResizeHandle | null {
  const half = hitSize / 2;
  for (const { handle, x, y } of getHandlePositions(bounds)) {
    if (Math.abs(pt.x - x) <= half && Math.abs(pt.y - y) <= half) return handle;
  }
  return null;
}

export function computeResizedBounds(start: Rect, handle: ResizeHandle, pt: Point): Rect {
  let left = start.x;
  let top = start.y;
  let right = start.x + start.w;
  let bottom = start.y + start.h;

  if (handle.includes("w")) left = pt.x;
  if (handle.includes("e")) right = pt.x;
  if (handle.includes("n")) top = pt.y;
  if (handle.includes("s")) bottom = pt.y;

  if (right - left < MIN_BBOX_SIZE) {
    if (handle.includes("w")) left = right - MIN_BBOX_SIZE;
    else right = left + MIN_BBOX_SIZE;
  }
  if (bottom - top < MIN_BBOX_SIZE) {
    if (handle.includes("n")) top = bottom - MIN_BBOX_SIZE;
    else bottom = top + MIN_BBOX_SIZE;
  }

  return normalizeRect({ x: left, y: top }, { x: right, y: bottom });
}

export function transformPointsToBounds(points: Point[], from: Rect, to: Rect): Point[] {
  if (from.w <= 0 || from.h <= 0) return points;
  return points.map((p) => ({
    x: to.x + ((p.x - from.x) / from.w) * to.w,
    y: to.y + ((p.y - from.y) / from.h) * to.h,
  }));
}

export function calcDisplayedImageSize(
  containerW: number,
  containerH: number,
  imageW: number,
  imageH: number,
): { w: number; h: number } {
  if (!containerW || !containerH || !imageW || !imageH) return { w: containerW, h: containerH };
  const imgAspect = imageW / imageH;
  const wrapAspect = containerW / containerH;
  if (imgAspect > wrapAspect) {
    return { w: containerW, h: containerW / imgAspect };
  }
  return { w: containerH * imgAspect, h: containerH };
}

/** 将屏幕像素长度换算为 SVG viewBox（原图像素）单位，使标注线宽/点大小在屏幕上保持稳定 */
export function screenPxToImageUnits(
  px: number,
  imageSize: { w: number; h: number },
  containerSize: { w: number; h: number },
  zoom: number,
): number {
  if (!imageSize.w || !imageSize.h || !containerSize.w || !containerSize.h || zoom <= 0) {
    return px;
  }
  const displayed = calcDisplayedImageSize(
    containerSize.w,
    containerSize.h,
    imageSize.w,
    imageSize.h,
  );
  const displayScale = displayed.w / imageSize.w;
  return px / (displayScale * zoom);
}

const NAMED_LABEL_COLORS: Record<string, string> = {
  blue: "#2563eb",
  red: "#dc2626",
  green: "#16a34a",
  yellow: "#ca8a04",
  orange: "#ea580c",
  purple: "#9333ea",
  pink: "#db2777",
  gray: "#6b7280",
  grey: "#6b7280",
};

export function resolveLabelColor(background: string): string {
  const trimmed = background.trim().toLowerCase();
  if (trimmed.startsWith("#") || trimmed.startsWith("rgb")) return background;
  return NAMED_LABEL_COLORS[trimmed] ?? background;
}

export function pointInPolygon(point: Point, polygon: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;
    const intersects =
      yi > point.y !== yj > point.y &&
      point.x < ((xj - xi) * (point.y - yi)) / (yj - yi + Number.EPSILON) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

export function findPolygonAtPoint(point: Point, polygons: CompletedPolygon[]): CompletedPolygon | null {
  for (let i = polygons.length - 1; i >= 0; i--) {
    if (pointInPolygon(point, polygons[i].points)) return polygons[i];
  }
  return null;
}

export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  return Boolean(target.closest(".cm-editor"));
}

export function computeLabelToggle(
  prevVisible: Set<string>,
  prevDraw: string | null,
  name: string,
  labelNames: string[],
): { visible: Set<string>; draw: string | null } {
  const isVisible = prevVisible.has(name);
  const nextVisible = new Set(prevVisible);
  if (isVisible) nextVisible.delete(name);
  else nextVisible.add(name);

  let nextDraw = prevDraw;
  if (!isVisible) nextDraw = name;
  else if (prevDraw === name) nextDraw = labelNames.find((n) => nextVisible.has(n)) ?? null;

  return { visible: nextVisible, draw: nextDraw };
}
