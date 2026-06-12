import { loadPersistedAnnotateWorkflow } from "../projectDatasetPersistence";
import { emit, store, workflowHydrated } from "./storeCore";
import { EMPTY_PROJECT_DATASET, type ProjectDataset } from "./types";
import { listeners } from "./storeCore";

export function subscribeProjectDataset(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getProjectDataset(projectSlug: string): ProjectDataset {
  return store.get(projectSlug) ?? EMPTY_PROJECT_DATASET;
}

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
