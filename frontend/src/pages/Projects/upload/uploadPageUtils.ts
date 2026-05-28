const IMAGE_EXT = /\.(jpe?g|png|bmp|webp|avif|gif)$/i;

export type UploadFilterTab = "all" | "annotated" | "unannotated";

export type UploadFileStatus = "processing" | "ready" | "uploading" | "complete" | "failed";

export type UploadPhase = "idle" | "uploading" | "done";

export type UploadFileItem = {
  id: string;
  file: File;
  previewUrl: string;
  annotated: boolean;
  status: UploadFileStatus;
  progress: number;
};

export function isUploadableImage(file: File): boolean {
  if (file.type.startsWith("image/")) return true;
  return IMAGE_EXT.test(file.name);
}

export function filesFromInput(list: FileList | File[] | null | undefined): File[] {
  if (!list?.length) return [];
  return Array.from(list).filter(isUploadableImage);
}

export function createUploadFileItem(file: File): UploadFileItem {
  return {
    id: crypto.randomUUID(),
    file,
    previewUrl: URL.createObjectURL(file),
    annotated: false,
    status: "processing",
    progress: 0,
  };
}

export function filterUploadFiles(
  files: UploadFileItem[],
  tab: UploadFilterTab,
): UploadFileItem[] {
  if (tab === "annotated") return files.filter((f) => f.annotated);
  if (tab === "unannotated") return files.filter((f) => !f.annotated);
  return files;
}

export function uploadFileCounts(files: UploadFileItem[]) {
  const annotated = files.filter((f) => f.annotated).length;
  return {
    all: files.length,
    annotated,
    unannotated: files.length - annotated,
  };
}

export function canStartUpload(files: UploadFileItem[]): boolean {
  return files.length > 0 && files.every((f) => f.status === "ready" || f.status === "complete");
}

export function uploadOverallProgress(files: UploadFileItem[]): number {
  const batch = files.filter((f) => f.status === "uploading" || f.status === "complete");
  if (!batch.length) return 0;
  return batch.reduce((sum, f) => sum + f.progress, 0) / batch.length;
}

export function revokeUploadFiles(files: UploadFileItem[]) {
  for (const f of files) URL.revokeObjectURL(f.previewUrl);
}
