import type { LabelStudioPolygonResult } from "@/lib/previewAnnotations";
import type { ImportedBrowseAnnotationPayload } from "../upload/uploadAnnotationImport";
import type { UploadFileItem } from "../upload/uploadPageUtils";
import {
  flushPendingWorkflowSaves,
  loadPersistedAnnotateWorkflow,
  savePersistedAnnotateWorkflow,
} from "./projectDatasetPersistence";

export type ProjectAnnotationEntry =
  | LabelStudioPolygonResult[]
  | ImportedBrowseAnnotationPayload;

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
  /** 后端 browse 返回的总图片数（可能大于内存中的 images 条数） */
  serverImageTotal: number | null;
  batches: ProjectBatch[];
  coverUrl: string | null;
  /** imageId → 标注结果（Label Studio 多边形或导入的矩形框） */
  annotationsByImageId: Record<string, ProjectAnnotationEntry>;
  /** 每次保存标注产生的 Dataset 任务 */
  datasetJobs: DatasetJob[];
};

/** 稳定空快照，供 useSyncExternalStore 使用（不可每次新建对象） */
export const EMPTY_PROJECT_DATASET: ProjectDataset = {
  images: [],
  serverImageTotal: null,
  batches: [],
  coverUrl: null,
  annotationsByImageId: {},
  datasetJobs: [],
};

const store = new Map<string, ProjectDataset>();
const listeners = new Set<() => void>();
const workflowHydrated = new Set<string>();

function persistAnnotateWorkflow(projectSlug: string): void {
  const current = store.get(projectSlug);
  if (!current) return;
  savePersistedAnnotateWorkflow(projectSlug, {
    batches: current.batches,
    datasetJobs: current.datasetJobs ?? [],
  });
}

function emit(projectSlug?: string) {
  listeners.forEach((fn) => fn());
  if (projectSlug) persistAnnotateWorkflow(projectSlug);
}

/**
 * Async hydration: load workflow data (batches + datasetJobs) from backend API.
 * Called once per project slug; subsequent calls are no-ops.
 */
export async function hydrateProjectWorkflow(projectSlug: string): Promise<void> {
  if (!projectSlug || workflowHydrated.has(projectSlug)) return;
  workflowHydrated.add(projectSlug);

  const persisted = await loadPersistedAnnotateWorkflow(projectSlug);
  if (!persisted) return;

  const current = store.get(projectSlug) ?? { ...EMPTY_PROJECT_DATASET };
  store.set(projectSlug, {
    ...current,
    batches: persisted.batches,
    datasetJobs: persisted.datasetJobs,
  });
  emit();
}

export function subscribeProjectDataset(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getProjectDataset(projectSlug: string): ProjectDataset {
  return store.get(projectSlug) ?? EMPTY_PROJECT_DATASET;
}

/** 用后端 browse 结果替换内存中的图片列表（保留批次与标注工作流状态） */
export function syncProjectImagesFromServer(
  projectSlug: string,
  serverImages: ProjectImage[],
  serverImageTotal?: number | null,
): void {
  const current = getProjectDataset(projectSlug);
  const coverUrl =
    current.coverUrl && serverImages.some((img) => img.previewUrl === current.coverUrl)
      ? current.coverUrl
      : serverImages[0]?.previewUrl ?? null;

  store.set(projectSlug, {
    ...current,
    images: serverImages,
    serverImageTotal: serverImageTotal ?? serverImages.length,
    coverUrl,
  });
  emit(projectSlug);
}

export function setProjectServerImageTotal(projectSlug: string, total: number): void {
  const current = getProjectDataset(projectSlug);
  if (current.serverImageTotal === total) return;
  store.set(projectSlug, { ...current, serverImageTotal: total });
  emit(projectSlug);
}

export function getProjectImageCount(projectSlug: string): number {
  const dataset = getProjectDataset(projectSlug);
  return dataset.serverImageTotal ?? dataset.images.length;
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
  emit(projectSlug);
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
  emit(projectSlug);
  syncAnnotatingBatchCompletion(projectSlug, batchId);
  return job;
}

export type ServerUploadedImageInput = {
  imageId: string;
  name: string;
  previewUrl: string;
  annotated: boolean;
  annotationPayload?: UploadFileItem["annotationPayload"];
};

export function addServerUploadBatch(
  projectSlug: string,
  batchName: string,
  files: ServerUploadedImageInput[],
): { batch: ProjectBatch | null; datasetCount: number } {
  const current = getProjectDataset(projectSlug);

  const allNewImages: ProjectImage[] = files.map((f) => ({
    id: f.imageId,
    name: f.name,
    previewUrl: f.previewUrl,
    annotated: f.annotated,
  }));

  const unannotatedFiles = files.filter((f) => !f.annotated);
  const datasetCount = files.length - unannotatedFiles.length;

  let batch: ProjectBatch | null = null;
  if (unannotatedFiles.length > 0) {
    batch = {
      id: crypto.randomUUID(),
      name: batchName.trim() || `于${new Date().toLocaleString("zh-CN")}创建`,
      createdAt: new Date().toISOString(),
      imageIds: unannotatedFiles.map((f) => f.imageId),
      status: "unassigned",
    };
  }

  const coverUrl = current.coverUrl ?? allNewImages[0]?.previewUrl ?? null;
  const mergedImages = [...current.images];
  for (const img of allNewImages) {
    const existingIndex = mergedImages.findIndex(
      (existing) => existing.name.toLowerCase() === img.name.toLowerCase(),
    );
    if (existingIndex >= 0) {
      mergedImages[existingIndex] = img;
    } else {
      mergedImages.push(img);
    }
  }

  const annotationsByImageId = { ...(current.annotationsByImageId ?? {}) };
  for (const f of files) {
    if (f.annotationPayload) {
      annotationsByImageId[f.imageId] = f.annotationPayload;
    }
  }

  store.set(projectSlug, {
    ...current,
    images: mergedImages,
    batches: batch ? [...current.batches, batch] : current.batches,
    coverUrl,
    annotationsByImageId,
  });
  emit(projectSlug);
  return { batch, datasetCount };
}

export function addUploadBatch(
  projectSlug: string,
  batchName: string,
  files: UploadFileItem[],
): { batch: ProjectBatch | null; datasetCount: number } {
  const current = getProjectDataset(projectSlug);

  // 所有图片都存储（已标注 + 未标注）
  const allNewImages: ProjectImage[] = files.map((f) => ({
    id: f.id,
    name: f.file.name,
    previewUrl: f.previewUrl,
    annotated: f.annotated,
  }));

  // 只有未标注的图片进入标注批次
  const unannotatedFiles = files.filter((f) => !f.annotated);
  const datasetCount = files.length - unannotatedFiles.length;

  // 仅为未标注图片创建批次
  let batch: ProjectBatch | null = null;
  if (unannotatedFiles.length > 0) {
    batch = {
      id: crypto.randomUUID(),
      name: batchName.trim() || `于${new Date().toLocaleString("zh-CN")}创建`,
      createdAt: new Date().toISOString(),
      imageIds: unannotatedFiles.map((f) => f.id),
      status: "unassigned",
    };
  }

  const coverUrl = current.coverUrl ?? allNewImages[0]?.previewUrl ?? null;
  const mergedImages = [...current.images];
  for (const img of allNewImages) {
    if (!mergedImages.some((existing) => existing.id === img.id)) {
      mergedImages.push(img);
    }
  }

  const annotationsByImageId = { ...(current.annotationsByImageId ?? {}) };
  for (const f of files) {
    if (f.annotationPayload) {
      annotationsByImageId[f.id] = f.annotationPayload;
    }
  }

  store.set(projectSlug, {
    ...current,
    images: mergedImages,
    batches: batch ? [...current.batches, batch] : current.batches,
    coverUrl,
    annotationsByImageId,
  });
  emit(projectSlug);
  return { batch, datasetCount };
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

export function getImageAnnotations(
  projectSlug: string,
  imageId: string,
): LabelStudioPolygonResult[] {
  const entry = getProjectDataset(projectSlug).annotationsByImageId?.[imageId];
  return listPolygonAnnotations(entry);
}

/** 将 store 中的标注条目规范为 Label Studio 多边形列表（导入矩形框格式暂不参与分析） */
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

/** 遍历标注条目中的类别名（兼容 Label Studio 多边形与导入的矩形框） */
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
  emit(projectSlug);
  return true;
}

/** 从项目数据集中批量删除图片（含各批次引用与标注缓存） */
export function removeImagesFromProject(
  projectSlug: string,
  imageIds: string[],
): number {
  if (imageIds.length === 0) return 0;

  const current = getProjectDataset(projectSlug);
  const idSet = new Set(imageIds);
  const removedImages = current.images.filter((img) => idSet.has(img.id));
  if (removedImages.length === 0) return 0;

  const removedPreviewUrls = new Set(removedImages.map((img) => img.previewUrl));
  const newImages = current.images.filter((img) => !idSet.has(img.id));
  const newBatches = current.batches.map((batch) => ({
    ...batch,
    imageIds: batch.imageIds.filter((id) => !idSet.has(id)),
  }));

  let coverUrl = current.coverUrl;
  if (coverUrl && removedPreviewUrls.has(coverUrl)) {
    coverUrl = newImages[0]?.previewUrl ?? null;
  }

  const annotations = { ...(current.annotationsByImageId ?? {}) };
  for (const imageId of imageIds) {
    delete annotations[imageId];
  }

  store.set(projectSlug, {
    ...current,
    images: newImages,
    batches: newBatches,
    coverUrl,
    annotationsByImageId: annotations,
  });
  emit(projectSlug);
  return removedImages.length;
}

// Flush pending workflow saves on page unload
if (typeof window !== "undefined") {
  window.addEventListener("beforeunload", () => {
    flushPendingWorkflowSaves();
  });
}
