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
  /** 用户自定义 Job 显示名（Rename Job） */
  displayName?: string;
};

/** 单次「保存标注」产生的 Dataset 列任务记录 */
export type DatasetJobChange = {
  imageId: string;
  polygonCount: number;
};

export type DatasetJob = {
  id: string;
  batchId: string;
  batchCreatedAt: string;
  /** 同一 batch 内第几次保存（从 1 起） */
  jobNumber: number;
  savedAt: string;
  labeler: string;
  imageIds: string[];
  changes: DatasetJobChange[];
  /** 本次保存纳入数据集的图像数 */
  acceptedImageCount: number;
  /** 保存后原批次中仍未标注的图像数 */
  remainingImageCount: number;
  /** 用户自定义 Job 显示名（Rename Job） */
  displayName?: string;
};

export type ProjectDataset = {
  images: ProjectImage[];
  batches: ProjectBatch[];
  coverUrl: string | null;
  /** imageId → Label Studio polygon 标注结果 */
  annotationsByImageId: Record<string, LabelStudioPolygonResult[]>;
  /** 每次保存标注产生的 Dataset 任务 */
  datasetJobs: DatasetJob[];
};

/** 稳定空快照，供 useSyncExternalStore 使用（不可每次新建对象） */
export const EMPTY_PROJECT_DATASET: ProjectDataset = {
  images: [],
  batches: [],
  coverUrl: null,
  annotationsByImageId: {},
  datasetJobs: [],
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

/** 项目封面：优先内存数据集（上传图），其次 API cover_url */
export function resolveProjectCoverDisplayUrl(
  projectSlug: string,
  apiCoverUrl?: string | null,
): string | null {
  return getProjectCoverUrl(projectSlug) ?? apiCoverUrl ?? null;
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

/** 批次内图像全部标注完成后，从「标注中」移至「数据集」列 */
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
  emit();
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

export function getDatasetJobs(projectSlug: string): DatasetJob[] {
  return getProjectDataset(projectSlug).datasetJobs ?? [];
}

export function getProjectImage(projectSlug: string, imageId: string): ProjectImage | null {
  return getProjectDataset(projectSlug).images.find((img) => img.id === imageId) ?? null;
}

export function recordDatasetJobFromSave(
  projectSlug: string,
  batchId: string,
  savedChanges: DatasetJobChange[],
): DatasetJob | null {
  if (savedChanges.length === 0) return null;

  const current = getProjectDataset(projectSlug);
  const batch = getProjectBatch(projectSlug, batchId);
  if (!batch) return null;

  const existingForBatch = (current.datasetJobs ?? []).filter((j) => j.batchId === batchId);
  const jobNumber = existingForBatch.length + 1;
  const labeler =
    batch.labeler ??
    (typeof localStorage !== "undefined" ? localStorage.getItem("username") ?? "You" : "You");

  const job: DatasetJob = {
    id: crypto.randomUUID(),
    batchId,
    batchCreatedAt: batch.createdAt,
    jobNumber,
    savedAt: new Date().toISOString(),
    labeler,
    imageIds: savedChanges.map((c) => c.imageId),
    changes: savedChanges,
    acceptedImageCount: savedChanges.length,
    remainingImageCount: getBatchImages(projectSlug, batchId).filter((img) => !img.annotated).length,
  };

  store.set(projectSlug, {
    ...current,
    datasetJobs: [...(current.datasetJobs ?? []), job],
  });
  emit();
  syncAnnotatingBatchCompletion(projectSlug, batchId);
  return job;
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
  emit();
  return true;
}

export function renameDatasetJobDisplayName(
  projectSlug: string,
  jobId: string,
  displayName: string,
): boolean {
  const trimmed = displayName.trim();
  if (!trimmed) return false;

  const current = getProjectDataset(projectSlug);
  const jobs = current.datasetJobs ?? [];
  const jobIndex = jobs.findIndex((j) => j.id === jobId);
  if (jobIndex === -1) return false;

  const newJobs = jobs.map((j, i) => (i === jobIndex ? { ...j, displayName: trimmed } : j));

  store.set(projectSlug, { ...current, datasetJobs: newJobs });
  emit();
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
  emit();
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

  for (const batch of getProjectDataset(projectSlug).batches) {
    if (batch.status === "annotating" && batch.imageIds.includes(imageId)) {
      syncAnnotatingBatchCompletion(projectSlug, batch.id);
    }
  }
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
