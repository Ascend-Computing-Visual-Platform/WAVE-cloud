import { emit, store } from "./storeCore";
import { getProjectDataset } from "./storeSubscription";
import type { ProjectImage } from "./types";

export function syncProjectImagesFromServer(
  projectSlug: string,
  serverImages: ProjectImage[],
  serverImageTotal?: number | null,
): void {
  const current = getProjectDataset(projectSlug);
  const coverUrl =
    current.coverUrl && serverImages.some((img) => img.previewUrl === current.coverUrl)
      ? current.coverUrl
      : serverImages[0]?.previewUrl ?? null;

  store.set(projectSlug, {
    ...current,
    images: serverImages,
    serverImageTotal: serverImageTotal ?? serverImages.length,
    coverUrl,
  });
  emit(projectSlug);
}

export function setProjectServerImageTotal(projectSlug: string, total: number): void {
  const current = getProjectDataset(projectSlug);
  if (current.serverImageTotal === total) return;
  store.set(projectSlug, { ...current, serverImageTotal: total });
  emit(projectSlug);
}

export function getProjectImageCount(projectSlug: string): number {
  const dataset = getProjectDataset(projectSlug);
  return dataset.serverImageTotal ?? dataset.images.length;
}

export function getProjectCoverUrl(projectSlug: string): string | null {
  const dataset = getProjectDataset(projectSlug);
  return dataset.coverUrl ?? dataset.images[0]?.previewUrl ?? null;
}

export function resolveProjectCoverDisplayUrl(
  projectSlug: string,
  apiCoverUrl?: string | null,
): string | null {
  return getProjectCoverUrl(projectSlug) ?? apiCoverUrl ?? null;
}

export function getProjectImage(projectSlug: string, imageId: string): ProjectImage | null {
  return getProjectDataset(projectSlug).images.find((img) => img.id === imageId) ?? null;
}

export function removeImagesFromProject(
  projectSlug: string,
  imageIds: string[],
): number {
  if (imageIds.length === 0) return 0;

  const current = getProjectDataset(projectSlug);
  const idSet = new Set(imageIds);
  const removedImages = current.images.filter((img) => idSet.has(img.id));
  if (removedImages.length === 0) return 0;

  const removedPreviewUrls = new Set(removedImages.map((img) => img.previewUrl));
  const newImages = current.images.filter((img) => !idSet.has(img.id));
  const newBatches = current.batches.map((batch) => ({
    ...batch,
    imageIds: batch.imageIds.filter((id) => !idSet.has(id)),
  }));

  let coverUrl = current.coverUrl;
  if (coverUrl && removedPreviewUrls.has(coverUrl)) {
    coverUrl = newImages[0]?.previewUrl ?? null;
  }

  const annotations = { ...(current.annotationsByImageId ?? {}) };
  for (const imageId of imageIds) {
    delete annotations[imageId];
  }

  store.set(projectSlug, {
    ...current,
    images: newImages,
    batches: newBatches,
    coverUrl,
    annotationsByImageId: annotations,
  });
  emit(projectSlug);
  return removedImages.length;
}
