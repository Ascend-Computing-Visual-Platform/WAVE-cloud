import { getBatchImages, getDatasetJobs, getProjectBatch, type DatasetJob, type ProjectBatch, type ProjectImage } from "../shared/projectDatasetStore";
import {
  formatDatasetJobTitle,
  formatUploadedBatchTitle,
  tp,
  type ProjectSortOption,
} from "../shared/projectI18nUtils";
import type { AnnotationJobTimelineEvent } from "./AnnotationJobTimelineView";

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

export function getDatasetJobDisplayTitle(job: DatasetJob, projectSlug: string): string {
  const custom = job.displayName?.trim();
  if (custom) return custom;
  const batch = getProjectBatch(projectSlug, job.batchId);
  const batchName = batch ? getBatchDisplayTitle(batch) : formatUploadedBatchTitle(job.batchCreatedAt);
  return formatDatasetJobTitle(batchName, job.jobNumber);
}

export function buildBatchTimelineEvents(
  projectSlug: string,
  batchId: string,
): AnnotationJobTimelineEvent[] {
  const batch = getProjectBatch(projectSlug, batchId);
  if (!batch) return [];

  const events: AnnotationJobTimelineEvent[] = [];
  const labeler = batch.labeler ?? getLabelerName();

  if (batch.assignedAt || batch.status === "annotating" || batch.status === "dataset") {
    events.push({
      id: `assigned-${batchId}`,
      actorName: labeler,
      actorAvatarUrl: resolveTimelineActorAvatar(labeler),
      message: tp("annotateBoard.jobDetail.jobAssigned", { name: labeler }),
      timestamp: batch.assignedAt ?? batch.createdAt,
    });
  }

  const jobs = getDatasetJobs(projectSlug)
    .filter((j) => j.batchId === batchId)
    .sort((a, b) => a.savedAt.localeCompare(b.savedAt));

  for (const job of jobs) {
    const acceptedCount = job.acceptedImageCount ?? job.imageIds.length;
    const remainingCount = job.remainingImageCount ?? 0;
    events.push({
      id: job.id,
      actorName: job.labeler,
      actorAvatarUrl: resolveTimelineActorAvatar(job.labeler),
      message: tp("annotateBoard.jobDetail.jobAcceptedToDataset", {
        name: job.labeler,
        acceptedCount,
        remainingCount,
      }),
      timestamp: job.savedAt,
    });
  }

  return events.sort((a, b) => a.timestamp.localeCompare(b.timestamp));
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

export function resolveTimelineActorAvatar(actorName: string): string | undefined {
  if (typeof localStorage === "undefined") return undefined;
  const username = localStorage.getItem("username");
  if (!username || username !== actorName) return undefined;
  return localStorage.getItem("avatar_url") ?? undefined;
}

export function sortDatasetJobs(jobs: DatasetJob[]): DatasetJob[] {
  return [...jobs].sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}
