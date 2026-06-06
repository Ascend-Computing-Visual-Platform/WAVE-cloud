import { useSyncExternalStore } from "react";
import {
  getProjectVersionState,
  subscribeProjectVersions,
  type ProjectVersionState,
} from "./projectVersionStore";

const EMPTY: ProjectVersionState = {
  versions: [],
  selectedVersionId: null,
  showWizard: false,
  draft: null,
  loading: false,
};

export function useProjectVersions(projectSlug: string | undefined): ProjectVersionState {
  return useSyncExternalStore(
    subscribeProjectVersions,
    () => (projectSlug ? getProjectVersionState(projectSlug) : EMPTY),
    () => EMPTY,
  );
}
