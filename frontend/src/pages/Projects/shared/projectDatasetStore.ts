import type { LabelStudioPolygonResult } from "@/lib/previewAnnotations";
import type { UploadFileItem } from "../upload/uploadPageUtils";

export type ProjectImage = {
  id: string;
  name: string;
  previewUrl: string;
  annotated: boolean;
};

export type BatchStatus = "unassigned" | "annotating" | "dataset";

export type ProjectBatch = {
  id: string;
  name: string;
  createdAt: string;
  imageIds: string[];
  status?: BatchStatus;
  labeler?: string;
  assignedAt?: string;
  instructions?: string;
};

export type ProjectDataset = {
  images: ProjectImage[];
  batches: ProjectBatch[];
  coverUrl: string | null;
  /** imageId → Label Studio polygon 标注结果 */
  annotationsByImageId: Record<string, LabelStudioPolygonResult[]>;
};

/** 稳定空快照，供 useSyncExternalStore 使用（不可每次新建对象） */
export const EMPTY_PROJECT_DATASET: ProjectDataset = {
  images: [],
  batches: [],
  coverUrl: null,
  annotationsByImageId: {},
};

const store = new Map<string, ProjectDataset>();
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((fn) => fn());
}

export function subscribeProjectDataset(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getProjectDataset(projectSlug: string): ProjectDataset {
  return store.get(projectSlug) ?? EMPTY_PROJECT_DATASET;
}

export function getProjectImageCount(projectSlug: string): number {
  return getProjectDataset(projectSlug).images.length;
}

export function getProjectCoverUrl(projectSlug: string): string | null {
  const dataset = getProjectDataset(projectSlug);
  return dataset.coverUrl ?? dataset.images[0]?.previewUrl ?? null;
}

export function getBatchStatus(batch: ProjectBatch): BatchStatus {
  return batch.status ?? "unassigned";
}

export function getBatchesByStatus(projectSlug: string, status: BatchStatus): ProjectBatch[] {
  return getProjectDataset(projectSlug).batches.filter((b) => getBatchStatus(b) === status);
}

export function getProjectBatch(projectSlug: string, batchId: string): ProjectBatch | null {
  return getProjectDataset(projectSlug).batches.find((b) => b.id === batchId) ?? null;
}

export function getBatchImages(projectSlug: string, batchId: string): ProjectImage[] {
  const batch = getProjectBatch(projectSlug, batchId);
  if (!batch) return [];
  const dataset = getProjectDataset(projectSlug);
  const idSet = new Set(batch.imageIds);
  return dataset.images.filter((img) => idSet.has(img.id));
}

export function addUploadBatch(
  projectSlug: string,
  batchName: string,
  files: UploadFileItem[],
): ProjectBatch {
  const current = getProjectDataset(projectSlug);
  const newImages: ProjectImage[] = files.map((f) => ({
    id: f.id,
    name: f.file.name,
    previewUrl: f.previewUrl,
    annotated: f.annotated,
  }));

  const batch: ProjectBatch = {
    id: crypto.randomUUID(),
    name: batchName.trim() || `于${new Date().toLocaleString("zh-CN")}创建`,
    createdAt: new Date().toISOString(),
    imageIds: newImages.map((img) => img.id),
    status: "unassigned",
  };

  const coverUrl = current.coverUrl ?? newImages[0]?.previewUrl ?? null;
  const mergedImages = [...current.images];
  for (const img of newImages) {
    if (!mergedImages.some((existing) => existing.id === img.id)) {
      mergedImages.push(img);
    }
  }

  store.set(projectSlug, {
    ...current,
    images: mergedImages,
    batches: [...current.batches, batch],
    coverUrl,
  });
  emit();
  return batch;
}

export function updateBatchInstructions(
  projectSlug: string,
  batchId: string,
  instructions: string,
): boolean {
  const current = getProjectDataset(projectSlug);
  const batchIndex = current.batches.findIndex((b) => b.id === batchId);
  if (batchIndex === -1) return false;

  const newBatches = current.batches.map((b, i) =>
    i === batchIndex ? { ...b, instructions } : b,
  );

  store.set(projectSlug, { ...current, batches: newBatches });
  emit();
  return true;
}

export function reassignBatchLabeler(
  projectSlug: string,
  batchId: string,
  labeler: string,
): boolean {
  const current = getProjectDataset(projectSlug);
  const batchIndex = current.batches.findIndex((b) => b.id === batchId);
  if (batchIndex === -1) return false;

  const newBatches = current.batches.map((b, i) =>
    i === batchIndex
      ? {
          ...b,
          labeler,
          assignedAt: new Date().toISOString(),
        }
      : b,
  );

  store.set(projectSlug, { ...current, batches: newBatches });
  emit();
  return true;
}

export function assignBatchToAnnotating(projectSlug: string, batchId: string): boolean {
  const current = getProjectDataset(projectSlug);
  const batchIndex = current.batches.findIndex((b) => b.id === batchId);
  if (batchIndex === -1) return false;

  const labeler =
    typeof localStorage !== "undefined" ? localStorage.getItem("username") ?? "You" : "You";

  const newBatches = current.batches.map((b, i) =>
    i === batchIndex
      ? {
          ...b,
          status: "annotating" as const,
          labeler,
          assignedAt: new Date().toISOString(),
        }
      : b,
  );

  store.set(projectSlug, { ...current, batches: newBatches });
  emit();
  return true;
}

export function getImageAnnotations(
  projectSlug: string,
  imageId: string,
): LabelStudioPolygonResult[] {
  return getProjectDataset(projectSlug).annotationsByImageId?.[imageId] ?? [];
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
  emit();
}

export function removeImageFromBatch(
  projectSlug: string,
  batchId: string,
  imageId: string,
): boolean {
  const current = getProjectDataset(projectSlug);
  const batchIndex = current.batches.findIndex((b) => b.id === batchId);
  if (batchIndex === -1) return false;

  const batch = current.batches[batchIndex];
  if (!batch.imageIds.includes(imageId)) return false;

  const removed = current.images.find((img) => img.id === imageId);
  const newImageIds = batch.imageIds.filter((id) => id !== imageId);
  const newImages = current.images.filter((img) => img.id !== imageId);
  const newBatches = current.batches.map((b, i) =>
    i === batchIndex ? { ...b, imageIds: newImageIds } : b,
  );

  let coverUrl = current.coverUrl;
  if (removed && coverUrl === removed.previewUrl) {
    coverUrl = newImages[0]?.previewUrl ?? null;
  }

  const annotations = { ...(current.annotationsByImageId ?? {}) };
  delete annotations[imageId];

  store.set(projectSlug, {
    ...current,
    images: newImages,
    batches: newBatches,
    coverUrl,
    annotationsByImageId: annotations,
  });
  emit();
  return true;
}
