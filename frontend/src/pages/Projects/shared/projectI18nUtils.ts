import i18n from "@/i18n";

const NS = "projects";

export function tp(key: string, options?: Record<string, unknown>): string {
  return String(i18n.t(key, { ns: NS, ...options }));
}

export type ProjectSortOption = "newest" | "oldest" | "name";

export function projectSortLabel(value: ProjectSortOption): string {
  return tp(`sort.${value}`);
}

export function formatUploadedBatchTitle(createdAt: string): string {
  const date = new Date(createdAt);
  const datePart = date.toLocaleString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const timePart = date.toLocaleString("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  return tp("annotateBoard.uploadedOn", { date: datePart, time: timePart });
}

export function formatDatasetJobTitle(batchCreatedAt: string, jobNumber: number): string {
  const base = formatUploadedBatchTitle(batchCreatedAt);
  if (jobNumber <= 1) return base;
  return tp("annotateBoard.jobNumberSuffix", { base, number: jobNumber });
}
