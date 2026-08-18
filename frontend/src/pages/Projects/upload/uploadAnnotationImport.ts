import { normalizeStem } from "./uploadPageUtils";

export type ImportedAnnotationBoxValue = {
  label: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
};

export type ImportedAnnotationPolygonValue = {
  label: string;
  points: [number, number][];
};

export type ImportedBrowseAnnotationPayload = {
  width: number;
  height: number;
  result: Array<
    | {
        type: "rectanglelabels";
        id: string;
        value: ImportedAnnotationBoxValue;
      }
    | {
        type: "polygonlabels";
        id: string;
        value: ImportedAnnotationPolygonValue;
      }
  >;
};

export type ImageNaturalSize = { width: number; height: number };

type CocoImageRecord = {
  id: string | number;
  file_name?: string;
  width?: number;
  height?: number;
};

type CocoAnnotationRecord = {
  image_id: string | number;
  category_id: string | number;
  bbox?: unknown;
  segmentation?: unknown;
};

type CocoRle = { counts?: unknown; size?: unknown };

function decodeCocoRleCounts(value: CocoRle): number[] | null {
  if (Array.isArray(value.counts)) {
    const counts = value.counts.map(Number);
    return counts.every((count) => Number.isInteger(count) && count >= 0) ? counts : null;
  }
  if (typeof value.counts !== "string") return null;

  const counts: number[] = [];
  let position = 0;
  while (position < value.counts.length) {
    let count = 0;
    let shift = 0;
    let character: number;
    do {
      character = value.counts.charCodeAt(position++) - 48;
      if (character < 0 || character > 63) return null;
      count |= (character & 0x1f) << shift;
      shift += 5;
      if (shift > 30) return null;
    } while (character & 0x20);

    if (character & 0x10) count |= -1 << shift;
    if (counts.length >= 2) count += counts[counts.length - 2]!;
    if (count < 0) return null;
    counts.push(count);
  }
  return counts;
}

function rleMaskToPolygon(value: CocoRle, bbox?: number[]): [number, number][] | null {
  const counts = decodeCocoRleCounts(value);
  if (!counts || !Array.isArray(value.size) || value.size.length < 2) return null;
  const height = Number(value.size[0]);
  const width = Number(value.size[1]);
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) return null;
  const minX = Math.max(0, Math.floor(Number(bbox?.[0] ?? 0)) - 1);
  const minY = Math.max(0, Math.floor(Number(bbox?.[1] ?? 0)) - 1);
  const maxX = Math.min(width - 1, Math.ceil(Number(bbox?.[0] ?? width) + Number(bbox?.[2] ?? 0)) + 1);
  const maxY = Math.min(height - 1, Math.ceil(Number(bbox?.[1] ?? height) + Number(bbox?.[3] ?? 0)) + 1);
  const foreground = new Set<number>();
  let cursor = 0;
  let isForeground = false;
  for (const rawCount of counts) {
    const count = Number(rawCount);
    if (!Number.isInteger(count) || count < 0 || cursor + count > width * height) return null;
    if (isForeground && count > 0) {
      const end = cursor + count;
      const firstX = Math.max(minX, Math.floor(cursor / height));
      const lastX = Math.min(maxX, Math.floor((end - 1) / height));
      for (let x = firstX; x <= lastX; x += 1) {
        const startY = Math.max(minY, cursor - x * height);
        const endY = Math.min(maxY + 1, end - x * height);
        for (let y = startY; y < endY; y += 1) foreground.add(y + x * height);
      }
    }
    cursor += count;
    isForeground = !isForeground;
  }
  if (cursor !== width * height || foreground.size < 3) return null;
  const at = (x: number, y: number) => x >= 0 && y >= 0 && x < width && y < height && foreground.has(y + x * height);
  const boundary: [number, number][] = [];
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      if (!at(x, y)) continue;
      if (at(x - 1, y) && at(x + 1, y) && at(x, y - 1) && at(x, y + 1)) continue;
      boundary.push([x, y]);
    }
  }
  if (boundary.length < 3) return null;
  const center = boundary.reduce(([x, y], [px, py]) => [x + px, y + py], [0, 0]);
  center[0] /= boundary.length;
  center[1] /= boundary.length;
  boundary.sort((a, b) => Math.atan2(a[1] - center[1], a[0] - center[0]) - Math.atan2(b[1] - center[1], b[0] - center[0]));
  return boundary;
}

function annotationPathKeys(name: string): string[] {
  const normalized = name.replaceAll("\\\\", "/").replace(/^\.\//, "").toLowerCase();
  const base = normalized.split("/").pop() ?? normalized;
  const stem = normalizeStem(base);
  return Array.from(new Set([normalized, base, stem]));
}

function cocoPoints(value: unknown): [number, number][][] {
  if (!Array.isArray(value)) return [];
  const polygons = Array.isArray(value[0]) ? value : [value];
  return polygons.flatMap((polygon) => {
    if (!Array.isArray(polygon) || polygon.length < 6) return [];
    const numbers = polygon.map(Number);
    if (numbers.some((number) => !Number.isFinite(number))) return [];
    const points: [number, number][] = [];
    for (let index = 0; index + 1 < numbers.length; index += 2) {
      points.push([numbers[index]!, numbers[index + 1]!]);
    }
    return points.length >= 3 ? [points] : [];
  });
}

/** Parse a COCO instances file into image-name keyed WAVE annotation payloads. */
export async function parseCocoAnnotationFile(
  file: File,
): Promise<Map<string, ImportedBrowseAnnotationPayload>> {
  const root = JSON.parse(await file.text()) as {
    images?: CocoImageRecord[];
    annotations?: CocoAnnotationRecord[];
    categories?: Array<{ id: string | number; name?: string }>;
  };
  if (!Array.isArray(root.images) || !Array.isArray(root.annotations)) {
    throw new Error("Invalid COCO annotation file");
  }

  const categories = new Map(
    (root.categories ?? []).map((category) => [String(category.id), category.name?.trim() || `class_${category.id}`]),
  );
  const grouped = new Map<string, CocoAnnotationRecord[]>();
  for (const annotation of root.annotations) {
    const key = String(annotation.image_id);
    const entries = grouped.get(key) ?? [];
    entries.push(annotation);
    grouped.set(key, entries);
  }

  const result = new Map<string, ImportedBrowseAnnotationPayload>();
  for (const image of root.images) {
    if (image.file_name == null) continue;
    const width = Number(image.width);
    const height = Number(image.height);
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) continue;
    const shapes: ImportedBrowseAnnotationPayload["result"] = [];
    for (const annotation of grouped.get(String(image.id)) ?? []) {
      const label = categories.get(String(annotation.category_id)) ?? `class_${annotation.category_id}`;
      const bbox = Array.isArray(annotation.bbox) ? annotation.bbox.map(Number) : [];
      if (bbox.length >= 4 && bbox.slice(0, 4).every(Number.isFinite)) {
        const [x, y, boxWidth, boxHeight] = bbox;
        if (boxWidth! > 0 && boxHeight! > 0) {
          shapes.push({
            type: "rectanglelabels",
            id: `coco-box-${String(image.id)}-${shapes.length}`,
            value: { label, x1: x!, y1: y!, x2: x! + boxWidth!, y2: y! + boxHeight! },
          });
        }
      }
      const segmentation = annotation.segmentation;
      const polygons = cocoPoints(segmentation);
      if (polygons.length === 0 && segmentation && typeof segmentation === "object" && !Array.isArray(segmentation)) {
        const points = rleMaskToPolygon(segmentation, bbox);
        if (points) polygons.push(points);
      }
      for (const points of polygons) {
        shapes.push({
          type: "polygonlabels",
          id: `coco-poly-${String(image.id)}-${shapes.length}`,
          value: { label, points },
        });
      }
    }
    if (shapes.length === 0) continue;
    const payload = { width, height, result: shapes };
    for (const key of annotationPathKeys(image.file_name)) result.set(key, payload);
  }
  return result;
}

export function findCocoPayload(
  index: Map<string, ImportedBrowseAnnotationPayload>,
  filename: string,
): ImportedBrowseAnnotationPayload | undefined {
  for (const key of annotationPathKeys(filename)) {
    const payload = index.get(key);
    if (payload) return payload;
  }
  return undefined;
}

function isCocoAnnotationFilename(file: File): boolean {
  const name = file.name.toLowerCase();
  return /^(annotations|_annotations\.coco|instances(?:_[^.]*)?|result|coco_annotations|coco)\.json$/.test(name);
}

export function findCocoAnnotationFile(list: FileList | File[] | null | undefined): File | undefined {
  return Array.from(list ?? []).find(isCocoAnnotationFilename);
}

/** 读取图片原始像素尺寸（用于 YOLO 坐标换算） */
export async function readImageNaturalSize(file: File): Promise<ImageNaturalSize | null> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      const size = { width: bitmap.width, height: bitmap.height };
      bitmap.close();
      return size;
    } catch {
      // fall through to Image()
    }
  }

  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

function isNormalizedYoloCoord(cx: number, cy: number, w: number, h: number): boolean {
  return cx >= 0 && cy >= 0 && w >= 0 && h >= 0 && cx <= 1.001 && cy <= 1.001 && w <= 1.001 && h <= 1.001;
}

function yoloBoxToPixels(
  cx: number,
  cy: number,
  w: number,
  h: number,
  imageSize: ImageNaturalSize,
): { x1: number; y1: number; x2: number; y2: number } {
  if (isNormalizedYoloCoord(cx, cy, w, h)) {
    const x1 = (cx - w / 2) * imageSize.width;
    const y1 = (cy - h / 2) * imageSize.height;
    const x2 = (cx + w / 2) * imageSize.width;
    const y2 = (cy + h / 2) * imageSize.height;
    return { x1, y1, x2, y2 };
  }

  return {
    x1: cx - w / 2,
    y1: cy - h / 2,
    x2: cx + w / 2,
    y2: cy + h / 2,
  };
}

const CLASS_LIST_NAMES = new Set(["classes.txt", "obj.names", "labels.txt"]);

function isClassListFile(name: string): boolean {
  return CLASS_LIST_NAMES.has(name.toLowerCase().split(/[/\\]/).pop() ?? "");
}

/** 从上传文件列表建立 stem → 标注文件索引 */
export function buildAnnotationFileIndex(
  list: FileList | File[] | null | undefined,
): Map<string, File> {
  const index = new Map<string, File>();
  if (!list?.length) return index;

  for (const file of Array.from(list)) {
    const lower = file.name.toLowerCase();
    if (lower.endsWith(".txt") && isClassListFile(file.name)) continue;
    if (/\.(txt|xml|json|jsonl|csv)$/i.test(lower)) {
      index.set(normalizeStem(file.name), file);
    }
  }
  return index;
}

export async function loadClassNamesFromFiles(
  list: FileList | File[] | null | undefined,
): Promise<string[] | undefined> {
  if (!list?.length) return undefined;
  const classFile = Array.from(list).find((f) => isClassListFile(f.name));
  if (!classFile) return undefined;

  const lines = (await classFile.text())
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  return lines.length > 0 ? lines : undefined;
}

export function parseYoloAnnotationText(
  text: string,
  classNames?: string[],
  imageSize?: ImageNaturalSize,
): ImportedBrowseAnnotationPayload | null {
  const lines = text.trim().split(/\r?\n/).filter((line) => line.trim());
  const result: ImportedBrowseAnnotationPayload["result"] = [];

  lines.forEach((line, index) => {
    const parts = line.trim().split(/\s+/);
    if (parts.length < 4) return;

    let classId: number | null = null;
    let rest: string[];

    if (parts.length >= 5) {
      classId = Number.parseInt(parts[0] ?? "", 10);
      rest = parts.slice(1);
    } else {
      rest = parts;
    }

    const label =
      classId !== null && Number.isFinite(classId) && classNames?.[classId]
        ? classNames[classId]
        : `class_${classId !== null && Number.isFinite(classId) ? classId : index}`;

    // YOLO-seg polygon: even number of coordinate tokens (>4) after class id
    if (rest.length > 4 && rest.length % 2 === 0 && Number.isFinite(Number.parseFloat(rest[0] ?? ""))) {
      const coords = rest.map((v) => Number.parseFloat(v ?? ""));
      if (coords.every(Number.isFinite)) {
        const points: [number, number][] = [];
        for (let i = 0; i < coords.length; i += 2) {
          points.push([coords[i]!, coords[i + 1]!]);
        }
        if (points.length >= 3) {
          const pixelPoints =
            imageSize && imageSize.width > 0 && imageSize.height > 0
              ? points.map(([x, y]) => [x * imageSize.width, y * imageSize.height] as [number, number])
              : points.map(([x, y]) => [x * 100, y * 100] as [number, number]);
          result.push({
            type: "polygonlabels",
            id: `yolo-poly-${index}`,
            value: { label: label!, points: pixelPoints },
          });
          return;
        }
      }
    }

    // YOLO box: class cx cy w h
    if (rest.length < 4) return;
    const cx = Number.parseFloat(rest[0] ?? "");
    const cy = Number.parseFloat(rest[1] ?? "");
    const w = Number.parseFloat(rest[2] ?? "");
    const h = Number.parseFloat(rest[3] ?? "");

    if (![cx, cy, w, h].every(Number.isFinite)) return;

    if (imageSize && imageSize.width > 0 && imageSize.height > 0) {
      const box = yoloBoxToPixels(cx, cy, w, h, imageSize);
      result.push({
        type: "rectanglelabels",
        id: `yolo-${index}`,
        value: {
          label: label!,
          x1: box.x1,
          y1: box.y1,
          x2: box.x2,
          y2: box.y2,
        },
      });
      return;
    }

    result.push({
      type: "rectanglelabels",
      id: `yolo-${index}`,
      value: {
        label: label!,
        x: (cx - w / 2) * 100,
        y: (cy - h / 2) * 100,
        width: w * 100,
        height: h * 100,
      },
    });
  });

  if (result.length === 0) return null;
  return {
    width: imageSize?.width ?? 0,
    height: imageSize?.height ?? 0,
    result,
  };
}

function parseVocXml(text: string): ImportedBrowseAnnotationPayload | null {
  const doc = new DOMParser().parseFromString(text, "application/xml");
  if (doc.querySelector("parsererror")) return null;

  const width = Number.parseFloat(doc.querySelector("size > width")?.textContent ?? "");
  const height = Number.parseFloat(doc.querySelector("size > height")?.textContent ?? "");
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return null;
  }

  const result: ImportedBrowseAnnotationPayload["result"] = [];
  doc.querySelectorAll("object").forEach((objectNode, index) => {
    const label = objectNode.querySelector("name")?.textContent?.trim() || `object_${index}`;
    const xmin = Number.parseFloat(objectNode.querySelector("bndbox > xmin")?.textContent ?? "");
    const ymin = Number.parseFloat(objectNode.querySelector("bndbox > ymin")?.textContent ?? "");
    const xmax = Number.parseFloat(objectNode.querySelector("bndbox > xmax")?.textContent ?? "");
    const ymax = Number.parseFloat(objectNode.querySelector("bndbox > ymax")?.textContent ?? "");
    if (![xmin, ymin, xmax, ymax].every(Number.isFinite)) return;

    result.push({
      type: "rectanglelabels",
      id: `voc-${index}`,
      value: {
        label,
        x1: xmin,
        y1: ymin,
        x2: xmax,
        y2: ymax,
      },
    });
  });

  if (result.length === 0) return null;
  return { width, height, result };
}

export async function parseAnnotationFile(
  file: File,
  classNames?: string[],
  imageSize?: ImageNaturalSize,
): Promise<ImportedBrowseAnnotationPayload | null> {
  const lower = file.name.toLowerCase();
  const text = await file.text();

  if (lower.endsWith(".txt")) {
    return parseYoloAnnotationText(text, classNames, imageSize);
  }
  if (lower.endsWith(".xml")) {
    return parseVocXml(text);
  }

  return null;
}

export function hasImportedAnnotationPayload(
  value: unknown,
): value is ImportedBrowseAnnotationPayload {
  if (!value || typeof value !== "object") return false;
  const data = value as ImportedBrowseAnnotationPayload;
  return Array.isArray(data.result) && data.result.length > 0;
}
