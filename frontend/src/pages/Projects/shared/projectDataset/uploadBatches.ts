import { createClientId } from "@/lib/id";
import type { UploadFileItem } from "../../upload/uploadPageUtils";
import { emit, store } from "./storeCore";
import { getProjectDataset } from "./storeSubscription";
import type { ProjectBatch, ProjectImage, ServerUploadedImageInput } from "./types";

export function addServerUploadBatch(
  projectSlug: string,
  batchName: string,
  files: ServerUploadedImageInput[],
): { batch: ProjectBatch | null; datasetCount: number } {
  const current = getProjectDataset(projectSlug);

  const allNewImages: ProjectImage[] = files.map((f) => ({
    id: f.imageId,
    name: f.name,
    previewUrl: f.previewUrl,
    annotated: f.annotated,
  }));

  const unannotatedFiles = files.filter((f) => !f.annotated);
  const datasetCount = files.length - unannotatedFiles.length;

  let batch: ProjectBatch | null = null;
  if (unannotatedFiles.length > 0) {
    batch = {
      id: createClientId(),
      name: batchName.trim() || `于${new Date().toLocaleString("zh-CN")}创建`,
      createdAt: new Date().toISOString(),
      imageIds: unannotatedFiles.map((f) => f.imageId),
      status: "unassigned",
    };
  }

  const coverUrl = current.coverUrl ?? allNewImages[0]?.previewUrl ?? null;
  const mergedImages = [...current.images];
  for (const img of allNewImages) {
    const existingIndex = mergedImages.findIndex(
      (existing) => existing.name.toLowerCase() === img.name.toLowerCase(),
    );
    if (existingIndex >= 0) {
      mergedImages[existingIndex] = img;
    } else {
      mergedImages.push(img);
    }
  }

  const annotationsByImageId = { ...(current.annotationsByImageId ?? {}) };
  for (const f of files) {
    if (f.annotationPayload) {
      annotationsByImageId[f.imageId] = f.annotationPayload;
    }
  }

  store.set(projectSlug, {
    ...current,
    images: mergedImages,
    batches: batch ? [...current.batches, batch] : current.batches,
    coverUrl,
    annotationsByImageId,
  });
  emit(projectSlug);
  return { batch, datasetCount };
}

export function addUploadBatch(
  projectSlug: string,
  batchName: string,
  files: UploadFileItem[],
): { batch: ProjectBatch | null; datasetCount: number } {
  const current = getProjectDataset(projectSlug);

  const allNewImages: ProjectImage[] = files.map((f) => ({
    id: f.id,
    name: f.file.name,
    previewUrl: f.previewUrl,
    annotated: f.annotated,
  }));

  const unannotatedFiles = files.filter((f) => !f.annotated);
  const datasetCount = files.length - unannotatedFiles.length;

  let batch: ProjectBatch | null = null;
  if (unannotatedFiles.length > 0) {
    batch = {
      id: createClientId(),
      name: batchName.trim() || `于${new Date().toLocaleString("zh-CN")}创建`,
      createdAt: new Date().toISOString(),
      imageIds: unannotatedFiles.map((f) => f.id),
      status: "unassigned",
    };
  }

  const coverUrl = current.coverUrl ?? allNewImages[0]?.previewUrl ?? null;
  const mergedImages = [...current.images];
  for (const img of allNewImages) {
    if (!mergedImages.some((existing) => existing.id === img.id)) {
      mergedImages.push(img);
    }
  }

  const annotationsByImageId = { ...(current.annotationsByImageId ?? {}) };
  for (const f of files) {
    if (f.annotationPayload) {
      annotationsByImageId[f.id] = f.annotationPayload;
    }
  }

  store.set(projectSlug, {
    ...current,
    images: mergedImages,
    batches: batch ? [...current.batches, batch] : current.batches,
    coverUrl,
    annotationsByImageId,
  });
  emit(projectSlug);
  return { batch, datasetCount };
}
