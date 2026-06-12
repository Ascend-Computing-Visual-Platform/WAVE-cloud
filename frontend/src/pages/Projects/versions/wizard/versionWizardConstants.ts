import type { VersionWizardStep } from "../versionUtils";

export const STEP_ORDER: VersionWizardStep[] = [
  "images",
  "splits",
  "preprocessing",
  "augmentation",
  "review",
];
