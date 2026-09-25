import { getProjectWorkflow, updateProjectWorkflow } from "@/api/projects";
import { loadStoredJson } from "@/lib/jsonStorage";
import type { BatchStatus, DatasetJob, ProjectBatch } from "./projectDatasetStore";

/** Legacy localStorage key prefix — used only for one-time migration */
const LEGACY_KEY_PREFIX = "wave.projectDataset.workflow.v1:";

export type PersistedAnnotateWorkflow = {
  batches: ProjectBatch[];
  datasetJobs: DatasetJob[];
};

const BATCH_STATUSES = new Set<BatchStatus>(["unassigned", "annotating", "review", "dataset"]);

function isString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function isBatchStatus(value: unknown): value is BatchStatus {
  return typeof value === "string" && BATCH_STATUSES.has(value as BatchStatus);
}

function isProjectBatch(value: unknown): value is ProjectBatch {
  if (!value || typeof value !== "object") return false;
  const batch = value as ProjectBatch;
  return (
    isString(batch.id) &&
    isString(batch.name) &&
    isString(batch.createdAt) &&
    Array.isArray(batch.imageIds) &&
    batch.imageIds.every(isString) &&
    (batch.status === undefined || isBatchStatus(batch.status))
  );
}

function isDatasetJobChange(value: unknown): value is DatasetJob["changes"][number] {
  if (!value || typeof value !== "object") return false;
  const change = value as DatasetJob["changes"][number];
  return isString(change.imageId) && typeof change.polygonCount === "number";
}

function isDatasetJob(value: unknown): value is DatasetJob {
  if (!value || typeof value !== "object") return false;
  const job = value as DatasetJob;
  return (
    isString(job.id) &&
    isString(job.batchId) &&
    isString(job.batchCreatedAt) &&
    typeof job.jobNumber === "number" &&
    isString(job.savedAt) &&
    isString(job.labeler) &&
    Array.isArray(job.imageIds) &&
    job.imageIds.every(isString) &&
    Array.isArray(job.changes) &&
    job.changes.every(isDatasetJobChange) &&
    typeof job.acceptedImageCount === "number" &&
    typeof job.remainingImageCount === "number"
  );
}

function parsePersistedWorkflow(value: unknown): PersistedAnnotateWorkflow | null {
  if (!value || typeof value !== "object") return null;
  const data = value as PersistedAnnotateWorkflow;
  if (!Array.isArray(data.batches) || !Array.isArray(data.datasetJobs)) return null;
  const batches = data.batches.filter(isProjectBatch);
  const datasetJobs = data.datasetJobs.filter(isDatasetJob);
  if (batches.length === 0 && datasetJobs.length === 0) return null;
  return { batches, datasetJobs };
}

/** Load from legacy localStorage for one-time migration. */
function loadLegacyWorkflow(projectSlug: string): PersistedAnnotateWorkflow | null {
  if (!projectSlug || typeof localStorage === "undefined") return null;
  const legacy = loadStoredJson(`${LEGACY_KEY_PREFIX}${projectSlug}`, parsePersistedWorkflow);
  if (legacy) {
    // Clear legacy key after reading to avoid stale data
    try { localStorage.removeItem(`${LEGACY_KEY_PREFIX}${projectSlug}`); } catch { /* ignore */ }
  }
  return legacy;
}

/**
 * Load persisted workflow (batches + datasetJobs) from the backend API.
 * Falls back to legacy localStorage data for migration, and if found,
 * writes it to the backend in the background.
 */
export async function loadPersistedAnnotateWorkflow(
  projectSlug: string,
): Promise<PersistedAnnotateWorkflow | null> {
  if (!projectSlug) return null;

  try {
    const serverData = await getProjectWorkflow(projectSlug);
    if (serverData) {
      const parsed = parsePersistedWorkflow(serverData);
      if (parsed) return parsed;
    }
  } catch {
    // Network error — fall through to legacy migration attempt
  }

  // Try legacy localStorage migration
  const legacy = loadLegacyWorkflow(projectSlug);
  if (legacy) {
    // Fire-and-forget: write legacy data to backend
    void savePersistedAnnotateWorkflow(projectSlug, legacy);
    return legacy;
  }

  return null;
}

// Debounce state for save operations
const pendingSaves = new Map<string, ReturnType<typeof setTimeout>>();
const latestData = new Map<string, PersistedAnnotateWorkflow>();
const SAVE_DEBOUNCE_MS = 500;

/**
 * Persist workflow data to the backend API with debounce.
 * Multiple rapid calls within the debounce window are coalesced into one request.
 */
export function savePersistedAnnotateWorkflow(
  projectSlug: string,
  workflow: PersistedAnnotateWorkflow,
): void {
  if (!projectSlug) return;

  latestData.set(projectSlug, workflow);

  const existing = pendingSaves.get(projectSlug);
  if (existing) clearTimeout(existing);

  const timer = setTimeout(() => {
    pendingSaves.delete(projectSlug);
    const data = latestData.get(projectSlug);
    if (!data) return;
    latestData.delete(projectSlug);

    void updateProjectWorkflow(projectSlug, data).catch(() => {
      // Silently ignore — data remains in memory cache
    });
  }, SAVE_DEBOUNCE_MS);

  pendingSaves.set(projectSlug, timer);
}

/** Flush any pending debounced saves immediately (useful before page unload). */
export function flushPendingWorkflowSaves(): void {
  for (const [projectSlug, timer] of pendingSaves) {
    clearTimeout(timer);
    const data = latestData.get(projectSlug);
    if (!data) continue;
    pendingSaves.delete(projectSlug);
    latestData.delete(projectSlug);

    void updateProjectWorkflow(projectSlug, data).catch(() => {});
  }
}
