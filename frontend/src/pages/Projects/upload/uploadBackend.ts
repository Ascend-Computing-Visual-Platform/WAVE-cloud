import {
  ensureDatasetForProject,
  presignDatasetImage,
  saveAnnotations,
  uploadDatasetImage,
} from "@/api/datasets";
import type { AnnotationPayload } from "@/types/api";
import type {
  ImageNaturalSize,
  ImportedBrowseAnnotationPayload,
} from "./uploadAnnotationImport";
import { readImageNaturalSize } from "./uploadAnnotationImport";
import { UPLOAD_TRANSFER_BATCH_SIZE, type UploadFileItem } from "./uploadPageUtils";

export type ServerUploadedItem = {
  imageId: string;
  taskId: string;
  name: string;
  previewUrl: string;
  annotated: boolean;
  annotationPayload?: ImportedBrowseAnnotationPayload;
};

export function importedPayloadToAnnotationPayload(
  imageId: string,
  payload: ImportedBrowseAnnotationPayload,
  imageSize?: ImageNaturalSize,
): AnnotationPayload {
  const width =
    payload.width > 1
      ? payload.width
      : imageSize && imageSize.width > 0
        ? imageSize.width
        : payload.width > 0
          ? payload.width
          : 1;
  const height =
    payload.height > 1
      ? payload.height
      : imageSize && imageSize.height > 0
        ? imageSize.height
        : payload.height > 0
          ? payload.height
          : 1;

  const boxes = payload.result.map((entry) => {
    const value = entry.value;
    if (
      value.x1 != null &&
      value.y1 != null &&
      value.x2 != null &&
      value.y2 != null
    ) {
      return {
        id: entry.id,
        label: value.label,
        x1: value.x1,
        y1: value.y1,
        x2: value.x2,
        y2: value.y2,
      };
    }

    const x = value.x ?? 0;
    const y = value.y ?? 0;
    const boxW = value.width ?? 0;
    const boxH = value.height ?? 0;
    const usesPercent = x <= 100 && y <= 100 && boxW <= 100 && boxH <= 100;

    if (usesPercent) {
      return {
        id: entry.id,
        label: value.label,
        x1: (x / 100) * width,
        y1: (y / 100) * height,
        x2: ((x + boxW) / 100) * width,
        y2: ((y + boxH) / 100) * height,
      };
    }

    return {
      id: entry.id,
      label: value.label,
      x1: x,
      y1: y,
      x2: x + boxW,
      y2: y + boxH,
    };
  });

  return {
    image_id: imageId,
    width,
    height,
    boxes,
    polygons: [],
  };
}

export async function uploadItemsToDataset(
  datasetId: string,
  items: UploadFileItem[],
  onProgress: (id: string, patch: Partial<UploadFileItem>) => void,
): Promise<ServerUploadedItem[]> {
  const uploaded: ServerUploadedItem[] = [];

  for (let i = 0; i < items.length; i += UPLOAD_TRANSFER_BATCH_SIZE) {
    const chunk = items.slice(i, i + UPLOAD_TRANSFER_BATCH_SIZE);
    const chunkResults = await Promise.all(
      chunk.map(async (item) => {
        onProgress(item.id, { status: "uploading", progress: 10 });
        try {
          const { image_id, task_id } = await uploadDatasetImage(datasetId, item.file);
          onProgress(item.id, { progress: 70 });

          if (item.annotationPayload) {
            const imageSize = await readImageNaturalSize(item.file);
            const payload = importedPayloadToAnnotationPayload(
              image_id,
              item.annotationPayload,
              imageSize ?? undefined,
            );
            await saveAnnotations(datasetId, payload);
          }

          const presign = await presignDatasetImage(datasetId, image_id);
          onProgress(item.id, {
            status: "complete",
            progress: 100,
            previewUrl: presign.url,
          });

          const uploadedItem: ServerUploadedItem = {
            imageId: image_id,
            taskId: task_id,
            name: item.file.name,
            previewUrl: presign.url,
            annotated: item.annotated,
            ...(item.annotationPayload ? { annotationPayload: item.annotationPayload } : {}),
          };
          return uploadedItem;
        } catch {
          onProgress(item.id, { status: "failed", progress: 0 });
          return null;
        }
      }),
    );

    for (const entry of chunkResults) {
      if (entry) uploaded.push(entry);
    }

    if (i + UPLOAD_TRANSFER_BATCH_SIZE < items.length) {
      await new Promise<void>((resolve) => {
        window.setTimeout(resolve, 0);
      });
    }
  }

  return uploaded;
}

export async function resolveUploadDataset(
  projectId: string,
  projectName: string,
): Promise<{ datasetId: string }> {
  const dataset = await ensureDatasetForProject(projectId, projectName);
  return { datasetId: dataset.id };
}
