import {
  flushPendingWorkflowSaves,
  savePersistedAnnotateWorkflow,
} from "../projectDatasetPersistence";
import type { ProjectDataset } from "./types";

export const store = new Map<string, ProjectDataset>();
export const listeners = new Set<() => void>();
export const workflowHydrated = new Set<string>();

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
