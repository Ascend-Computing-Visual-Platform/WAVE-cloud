import { emit, store } from "./storeCore";
import { getProjectDataset } from "./storeSubscription";
import type { BatchStatus, ProjectBatch } from "./types";

export function getProjectBatch(projectSlug: string, batchId: string): ProjectBatch | null {
  return getProjectDataset(projectSlug).batches.find((b) => b.id === batchId) ?? null;
}

export function getBatchImages(projectSlug: string, batchId: string) {
  const batch = getProjectBatch(projectSlug, batchId);
  if (!batch) return [];
  const dataset = getProjectDataset(projectSlug);
  const idSet = new Set(batch.imageIds);
  return dataset.images.filter((img) => idSet.has(img.id));
}

export function isBatchFullyAnnotated(projectSlug: string, batch: ProjectBatch): boolean {
  const images = getBatchImages(projectSlug, batch.id);
  if (images.length === 0) return false;
  return images.every((img) => img.annotated);
}

export function getBatchStatus(batch: ProjectBatch, projectSlug?: string): BatchStatus {
  const stored = batch.status ?? "unassigned";
  if (projectSlug && stored === "annotating" && isBatchFullyAnnotated(projectSlug, batch)) {
    return "dataset";
  }
  return stored;
}

export function getBatchesByStatus(projectSlug: string, status: BatchStatus): ProjectBatch[] {
  return getProjectDataset(projectSlug).batches.filter(
    (b) => getBatchStatus(b, projectSlug) === status,
  );
}

export function syncAnnotatingBatchCompletion(projectSlug: string, batchId?: string): void {
  const current = getProjectDataset(projectSlug);
  let changed = false;
  const newBatches = current.batches.map((b) => {
    if (b.status !== "annotating") return b;
    if (batchId && b.id !== batchId) return b;
    if (!isBatchFullyAnnotated(projectSlug, b)) return b;
    changed = true;
    return { ...b, status: "dataset" as const };
  });
  if (!changed) return;
  store.set(projectSlug, { ...current, batches: newBatches });
  emit(projectSlug);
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
  emit(projectSlug);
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
  emit(projectSlug);
  return true;
}

export function renameBatchDisplayName(
  projectSlug: string,
  batchId: string,
  displayName: string,
): boolean {
  const trimmed = displayName.trim();
  if (!trimmed) return false;

  const current = getProjectDataset(projectSlug);
  const batchIndex = current.batches.findIndex((b) => b.id === batchId);
  if (batchIndex === -1) return false;

  const newBatches = current.batches.map((b, i) =>
    i === batchIndex ? { ...b, displayName: trimmed } : b,
  );

  store.set(projectSlug, { ...current, batches: newBatches });
  emit(projectSlug);
  return true;
}

export function deleteProjectBatch(projectSlug: string, batchId: string): boolean {
  const current = getProjectDataset(projectSlug);
  const batchIndex = current.batches.findIndex((b) => b.id === batchId);
  if (batchIndex === -1) return false;

  const newBatches = current.batches.filter((b) => b.id !== batchId);
  const newJobs = (current.datasetJobs ?? []).filter((j) => j.batchId !== batchId);

  store.set(projectSlug, {
    ...current,
    batches: newBatches,
    datasetJobs: newJobs,
  });
  emit(projectSlug);
  return true;
}

export function assignBatchToAnnotating(
  projectSlug: string,
  batchId: string,
  labelerName?: string,
): boolean {
  const current = getProjectDataset(projectSlug);
  const batchIndex = current.batches.findIndex((b) => b.id === batchId);
  if (batchIndex === -1) return false;

  const labeler =
    labelerName?.trim() ||
    (typeof localStorage !== "undefined" ? localStorage.getItem("username") ?? "You" : "You");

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
  emit(projectSlug);
  return true;
}

/**
 * 将批次置于「待审核」状态。自动标注在写入结果前调用，
 * 避免 saveImageAnnotations 触发自动完成同步而直接进入数据集。
 */
export function markBatchAwaitingReview(projectSlug: string, batchId: string): boolean {
  const current = getProjectDataset(projectSlug);
  const batchIndex = current.batches.findIndex((b) => b.id === batchId);
  if (batchIndex === -1) return false;

  const newBatches = current.batches.map((b, i) =>
    i === batchIndex ? { ...b, status: "review" as const } : b,
  );

  store.set(projectSlug, { ...current, batches: newBatches });
  emit(projectSlug);
  return true;
}

/** 人工审核通过后，将批次纳入数据集。 */
export function approveBatchReview(projectSlug: string, batchId: string): boolean {
  const current = getProjectDataset(projectSlug);
  const batchIndex = current.batches.findIndex((b) => b.id === batchId);
  if (batchIndex === -1) return false;

  const newBatches = current.batches.map((b, i) =>
    i === batchIndex ? { ...b, status: "dataset" as const } : b,
  );

  store.set(projectSlug, { ...current, batches: newBatches });
  emit(projectSlug);
  return true;
}

export function removeImageFromBatch(
  projectSlug: string,
  batchId: string,
  imageId: string,
): boolean {
  const current = getProjectDataset(projectSlug);
  const batchIndex = current.batches.findIndex((b) => b.id === batchId);
  if (batchIndex === -1) return false;

  const batch = current.batches[batchIndex]!;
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
  emit(projectSlug);
  return true;
}
