import type { ProjectDataset } from "../shared/projectDatasetStore";

export type VersionWizardStep =
  | "images"
  | "splits"
  | "preprocessing"
  | "augmentation"
  | "review";

export function defaultVersionName(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  const h = date.getHours() % 12 || 12;
  const min = String(date.getMinutes()).padStart(2, "0");
  const ampm = date.getHours() >= 12 ? "pm" : "am";
  return `${y}-${m}-${d} ${h}:${min}${ampm}`;
}

export function countDatasetClasses(dataset: ProjectDataset): number {
  const labels = new Set<string>();
  for (const results of Object.values(dataset.annotationsByImageId)) {
    for (const result of results) {
      for (const label of result.value.polygonlabels ?? []) {
        if (label.trim()) labels.add(label.trim());
      }
    }
  }
  return labels.size;
}

export function countAnnotatedImages(dataset: ProjectDataset): number {
  return dataset.images.filter(
    (img) =>
      img.annotated ||
      (dataset.annotationsByImageId[img.id]?.length ?? 0) > 0,
  ).length;
}

export function countUnannotatedImages(dataset: ProjectDataset): number {
  return dataset.images.length - countAnnotatedImages(dataset);
}
