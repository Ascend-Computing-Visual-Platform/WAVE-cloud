import type { LabelStudioPolygonResult } from "@/lib/previewAnnotations";
import { getBatchImages, getImageAnnotations } from "../shared/projectDatasetStore";
import type { ProjectImage } from "../shared/projectDatasetStore";

export function areAnnotationResultsEqual(
  a: LabelStudioPolygonResult[],
  b: LabelStudioPolygonResult[],
): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function buildInitialWorkingAnnotations(
  projectSlug: string | undefined,
  batchId: string | undefined,
): Record<string, LabelStudioPolygonResult[]> {
  if (!projectSlug || !batchId) return {};
  const images = getBatchImages(projectSlug, batchId);
  const out: Record<string, LabelStudioPolygonResult[]> = {};
  for (const img of images) {
    out[img.id] = getImageAnnotations(projectSlug, img.id);
  }
  return out;
}

export function batchHasUnsavedAnnotations(
  projectSlug: string,
  images: ProjectImage[],
  workingByImageId: Record<string, LabelStudioPolygonResult[]>,
): boolean {
  for (const img of images) {
    const working = workingByImageId[img.id] ?? getImageAnnotations(projectSlug, img.id);
    const saved = getImageAnnotations(projectSlug, img.id);
    if (!areAnnotationResultsEqual(working, saved)) return true;
  }
  return false;
}

export function isCurrentImageDirty(
  projectSlug: string,
  imageId: string,
  working: LabelStudioPolygonResult[],
): boolean {
  return !areAnnotationResultsEqual(working, getImageAnnotations(projectSlug, imageId));
}
