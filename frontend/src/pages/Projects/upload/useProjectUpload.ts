import { useSyncExternalStore } from "react";
import {
  getProjectUploadSnapshot,
  subscribeProjectUpload,
  type ProjectUploadSnapshot,
} from "./projectUploadStore";

const EMPTY: ProjectUploadSnapshot = {
  pendingFiles: [],
  importingCount: 0,
  uploadPhase: "idle",
  batchName: "",
};

export function useProjectUpload(projectSlug: string | undefined): ProjectUploadSnapshot {
  return useSyncExternalStore(
    subscribeProjectUpload,
    () => (projectSlug ? getProjectUploadSnapshot(projectSlug) : EMPTY),
    () => EMPTY,
  );
}
