import type { LabelStudioPolygonResult } from "@/lib/previewAnnotations";
import type { AnnotationPayload, DatasetAnnotationRecord } from "@/types/api";
import { syncAnnotatingBatchCompletion } from "./projectBatches";
import { emit, store } from "./storeCore";
import { getProjectDataset } from "./storeSubscription";
import type { ProjectAnnotationEntry } from "./types";

function isPoint(value: unknown): value is [number, number] {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    typeof value[0] === "number" &&
    typeof value[1] === "number"
  );
}

function isDatasetAnnotationRecord(value: unknown): value is DatasetAnnotationRecord {
  if (!value || typeof value !== "object") return false;
  const record = value as DatasetAnnotationRecord;
  return (
    record.version === 1 &&
    typeof record.image_id === "string" &&
    typeof record.width === "number" &&
    record.width > 0 &&
    typeof record.height === "number" &&
    record.height > 0 &&
    Array.isArray(record.result) &&
    record.result.every((item) =>
      item?.type === "polygonlabels" &&
      typeof item.value?.id === "string" &&
      typeof item.value?.label === "string" &&
      typeof item.value?.from_name === "string" &&
      typeof item.value?.to_name === "string" &&
      Array.isArray(item.value?.points) &&
      item.value.points.every(isPoint),
    )
  );
}

export function labelStudioResultsToAnnotationPayload(
  imageId: string,
  results: LabelStudioPolygonResult[],
  imageSize: { w: number; h: number },
): AnnotationPayload {
  const width = results[0]?.original_width || imageSize.w;
  const height = results[0]?.original_height || imageSize.h;
  if (width <= 0 || height <= 0) {
    throw new Error("图片尺寸不可用，无法保存标注");
  }

  return {
    image_id: imageId,
    width,
    height,
    boxes: [],
    polygons: results.map((result) => ({
      id: result.id,
      label: result.value.polygonlabels[0] ?? "object",
      points: result.value.points,
      from_name: result.from_name,
      to_name: result.to_name,
    })),
  };
}

export function datasetAnnotationToLabelStudioResults(
  raw: DatasetAnnotationRecord,
): LabelStudioPolygonResult[] {
  return raw.result.map((item) => ({
    id: item.value.id,
    original_width: raw.width,
    original_height: raw.height,
    image_rotation: 0,
    value: {
      points: item.value.points,
      closed: true,
      polygonlabels: [item.value.label],
    },
    from_name: item.value.from_name,
    to_name: item.value.to_name,
    type: "polygonlabels",
    origin: "manual",
  }));
}

/** Merge backend-persisted editor geometry, never accepting records outside this project. */
export function syncProjectAnnotationsFromServer(
  projectSlug: string,
  rawByImageId: Record<string, unknown>,
): void {
  const current = getProjectDataset(projectSlug);
  const imageIds = new Set(current.images.map((image) => image.id));
  const annotationsByImageId = { ...current.annotationsByImageId };
  const persistedIds = new Set<string>();

  for (const [imageId, raw] of Object.entries(rawByImageId)) {
    if (!imageIds.has(imageId) || !isDatasetAnnotationRecord(raw) || raw.image_id !== imageId) {
      continue;
    }
    annotationsByImageId[imageId] = datasetAnnotationToLabelStudioResults(raw);
    persistedIds.add(imageId);
  }

  if (persistedIds.size === 0) return;
  store.set(projectSlug, {
    ...current,
    images: current.images.map((image) =>
      persistedIds.has(image.id) ? { ...image, annotated: true } : image,
    ),
    annotationsByImageId,
  });
  emit();
}

export function listPolygonAnnotations(
  entry: ProjectAnnotationEntry | undefined,
): LabelStudioPolygonResult[] {
  if (!entry) return [];
  return Array.isArray(entry) ? entry : [];
}

export function projectAnnotationHasShapes(entry: ProjectAnnotationEntry | undefined): boolean {
  if (!entry) return false;
  if (Array.isArray(entry)) return entry.length > 0;
  return entry.result.length > 0;
}

export function forEachAnnotationLabel(
  entry: ProjectAnnotationEntry | undefined,
  callback: (label: string) => void,
): void {
  if (!entry) return;
  if (Array.isArray(entry)) {
    for (const result of entry) {
      for (const label of result.value.polygonlabels ?? []) {
        const trimmed = label.trim();
        if (trimmed) callback(trimmed);
      }
    }
    return;
  }
  for (const item of entry.result) {
    const label = item.value.label?.trim();
    if (label) callback(label);
  }
}

export function getImageAnnotations(
  projectSlug: string,
  imageId: string,
): LabelStudioPolygonResult[] {
  const entry = getProjectDataset(projectSlug).annotationsByImageId?.[imageId];
  return listPolygonAnnotations(entry);
}

export function saveImageAnnotations(
  projectSlug: string,
  imageId: string,
  results: LabelStudioPolygonResult[],
  options?: { persisted?: boolean },
): void {
  const current = getProjectDataset(projectSlug);
  const annotated = options?.persisted || results.length > 0;
  const images = current.images.map((img) =>
    img.id === imageId ? { ...img, annotated } : img,
  );

  store.set(projectSlug, {
    ...current,
    images,
    annotationsByImageId: {
      ...(current.annotationsByImageId ?? {}),
      [imageId]: results,
    },
  });
  emit(projectSlug);

  for (const batch of getProjectDataset(projectSlug).batches) {
    if (batch.status === "annotating" && batch.imageIds.includes(imageId)) {
      syncAnnotatingBatchCompletion(projectSlug, batch.id);
    }
  }
}
