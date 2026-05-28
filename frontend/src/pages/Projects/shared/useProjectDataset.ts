import { useSyncExternalStore } from "react";
import {
  EMPTY_PROJECT_DATASET,
  getProjectDataset,
  subscribeProjectDataset,
} from "./projectDatasetStore";

export function useProjectDataset(projectSlug: string | undefined) {
  return useSyncExternalStore(
    subscribeProjectDataset,
    () => (projectSlug ? getProjectDataset(projectSlug) : EMPTY_PROJECT_DATASET),
    () => EMPTY_PROJECT_DATASET,
  );
}
