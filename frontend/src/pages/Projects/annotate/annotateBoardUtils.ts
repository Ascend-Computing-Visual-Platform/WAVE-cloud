import { getBatchImages, type DatasetJob, type ProjectBatch, type ProjectImage } from "../shared/projectDatasetStore";
import {
  formatDatasetJobTitle,
  formatUploadedBatchTitle,
  tp,
  type ProjectSortOption,
} from "../shared/projectI18nUtils";

export type SortOption = ProjectSortOption;

export type BatchAnnotationStats = {
  total: number;
  annotated: number;
  unannotated: number;
  rejected: number;
  approved: number;
};

export function sortBatches(batches: ProjectBatch[], sortBy: SortOption): ProjectBatch[] {
  const list = [...batches];
  if (sortBy === "newest") {
    return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  if (sortBy === "oldest") {
    return list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }
  return list.sort((a, b) => a.name.localeCompare(b.name, "en"));
}

export function formatRoboflowBatchTitle(createdAt: string): string {
  return formatUploadedBatchTitle(createdAt);
}

export { formatDatasetJobTitle } from "../shared/projectI18nUtils";

export function getBatchDisplayTitle(batch: ProjectBatch): string {
  const custom = batch.displayName?.trim();
  if (custom) return custom;
  return formatRoboflowBatchTitle(batch.createdAt);
}

export function getDatasetJobDisplayTitle(job: DatasetJob): string {
  const custom = job.displayName?.trim();
  if (custom) return custom;
  return formatDatasetJobTitle(job.batchCreatedAt, job.jobNumber);
}

export function formatDatasetJobChangesSummary(
  changes: Array<{ imageId: string; polygonCount: number }>,
  getImageName: (imageId: string) => string | undefined,
): string {
  if (changes.length === 0) return "";
  const parts = changes.map((c) => {
    const name = getImageName(c.imageId) ?? tp("annotateBoard.imageFallback");
    const labelWord = tp("annotateBoard.labelWord", { count: c.polygonCount });
    return tp("annotateBoard.changesSummary", {
      name,
      count: c.polygonCount,
      labelWord,
    });
  });
  return parts.join(", ");
}

export function getBatchAnnotationStats(
  projectSlug: string,
  batchId: string,
  images?: ProjectImage[],
): BatchAnnotationStats {
  const batchImages = images ?? getBatchImages(projectSlug, batchId);
  const total = batchImages.length;
  const annotated = batchImages.filter((img) => img.annotated).length;
  return {
    total,
    annotated,
    unannotated: total - annotated,
    rejected: 0,
    approved: 0,
  };
}

export function pct(count: number, total: number): number {
  if (total <= 0) return 0;
  return (count / total) * 100;
}

export function getLabelerName(): string {
  if (typeof localStorage === "undefined") return tp("annotateBoard.you");
  return localStorage.getItem("username") ?? tp("annotateBoard.you");
}

export function sortDatasetJobs(jobs: DatasetJob[]): DatasetJob[] {
  return [...jobs].sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}
