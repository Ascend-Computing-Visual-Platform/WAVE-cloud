import {
  flushPendingWorkflowSaves,
  savePersistedAnnotateWorkflow,
} from "../projectDatasetPersistence";
import { EMPTY_PROJECT_DATASET, type ProjectDataset } from "./types";

export const store = new Map<string, ProjectDataset>();
export const listeners = new Set<() => void>();
export const workflowHydrated = new Set<string>();

/** Store the server-authoritative dataset identity resolved for a project. */
export function setProjectDatasetId(projectSlug: string, datasetId: string): void {
  if (!projectSlug || !datasetId) return;
  const current = store.get(projectSlug);
  if (current?.datasetId === datasetId) return;
  store.set(projectSlug, {
    ...(current ?? { ...EMPTY_PROJECT_DATASET }),
    datasetId,
  });
  emit();
}

export function persistAnnotateWorkflow(projectSlug: string): void {
  const current = store.get(projectSlug);
  if (!current) return;
  savePersistedAnnotateWorkflow(projectSlug, {
    batches: current.batches,
    datasetJobs: current.datasetJobs ?? [],
  });
}

export function emit(projectSlug?: string): void {
  listeners.forEach((fn) => fn());
  if (projectSlug) persistAnnotateWorkflow(projectSlug);
}

export function registerBeforeUnloadFlush(): void {
  if (typeof window === "undefined") return;
  window.addEventListener("beforeunload", () => {
    flushPendingWorkflowSaves();
  });
}
