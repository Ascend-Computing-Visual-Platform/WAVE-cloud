import { createClientId } from "@/lib/id";
import { getBatchImages, getProjectBatch, syncAnnotatingBatchCompletion } from "./projectBatches";
import { emit, store } from "./storeCore";
import { getProjectDataset } from "./storeSubscription";
import type { DatasetJob, DatasetJobChange } from "./types";

export function getDatasetJobs(projectSlug: string): DatasetJob[] {
  return getProjectDataset(projectSlug).datasetJobs ?? [];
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
    id: createClientId(),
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
