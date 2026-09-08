import type { LabelStudioPolygonResult } from "@/lib/previewAnnotations";
import { syncAnnotatingBatchCompletion } from "./projectBatches";
import { emit, store } from "./storeCore";
import { getProjectDataset } from "./storeSubscription";
import type { ProjectAnnotationEntry } from "./types";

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

export function saveDraftImageAnnotations(
  projectSlug: string,
  imageId: string,
  results: LabelStudioPolygonResult[],
): void {
  const current = getProjectDataset(projectSlug);
  store.set(projectSlug, {
    ...current,
    annotationsByImageId: {
      ...(current.annotationsByImageId ?? {}),
      [imageId]: results,
    },
  });
  emit(projectSlug);
}

export function saveImageAnnotations(
  projectSlug: string,
  imageId: string,
  results: LabelStudioPolygonResult[],
): void {
  const current = getProjectDataset(projectSlug);
  const annotated = results.length > 0;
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
