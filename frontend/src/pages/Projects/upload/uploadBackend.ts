import {
  ensureDatasetForProject,
  listDatasetImages,
  presignDatasetImage,
  saveAnnotations,
  uploadDatasetImage,
} from "@/api/datasets";
import axios from "axios";
import type { AnnotationPayload } from "@/types/api";
import type {
  ImageNaturalSize,
  ImportedBrowseAnnotationPayload,
} from "./uploadAnnotationImport";
import { readImageNaturalSize } from "./uploadAnnotationImport";
import {
  buildAnnotationFileIndex,
  loadClassNamesFromFiles,
  parseAnnotationFile,
} from "./uploadAnnotationImport";
import {
  normalizeStem,
  UPLOAD_BACKEND_BATCH_MS,
  UPLOAD_TRANSFER_BATCH_SIZE,
  type UploadFileItem,
} from "./uploadPageUtils";

export type ExistingAnnotationImportResult = {
  matched: number;
  saved: number;
  failed: number;
};

export async function importAnnotationsForExistingImages(
  projectId: string,
  projectName: string,
  files: FileList | File[] | null | undefined,
): Promise<ExistingAnnotationImportResult> {
  const annotationIndex = buildAnnotationFileIndex(files);
  if (annotationIndex.size === 0) return { matched: 0, saved: 0, failed: 0 };

  const { datasetId } = await resolveUploadDataset(projectId, projectName);
  const images = await listDatasetImages(datasetId);
  const classNames = await loadClassNamesFromFiles(files);
  let matched = 0;
  let saved = 0;
  let failed = 0;

  for (const image of images) {
    const annotationFile = annotationIndex.get(normalizeStem(image.filename));
    if (!annotationFile) continue;
    matched += 1;
    try {
      const imported = await parseAnnotationFile(annotationFile, classNames);
      if (!imported) {
        failed += 1;
        continue;
      }
      await withRateLimitRetry(() =>
        saveAnnotations(
          datasetId,
          importedPayloadToAnnotationPayload(image.id, imported),
        ),
      );
      saved += 1;
    } catch {
      failed += 1;
    }
  }

  return { matched, saved, failed };
}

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

  const boxes = payload.result.flatMap((entry) => {
    if (entry.type !== "rectanglelabels") return [];
    const value = entry.value;
    if (
      value.x1 != null &&
      value.y1 != null &&
      value.x2 != null &&
      value.y2 != null
    ) {
      return [{
        id: entry.id,
        label: value.label,
        x1: value.x1,
        y1: value.y1,
        x2: value.x2,
        y2: value.y2,
      }];
    }

    const x = value.x ?? 0;
    const y = value.y ?? 0;
    const boxW = value.width ?? 0;
    const boxH = value.height ?? 0;
    const usesPercent = x <= 100 && y <= 100 && boxW <= 100 && boxH <= 100;

    if (usesPercent) {
      return [{
        id: entry.id,
        label: value.label,
        x1: (x / 100) * width,
        y1: (y / 100) * height,
        x2: ((x + boxW) / 100) * width,
        y2: ((y + boxH) / 100) * height,
      }];
    }

    return [{
      id: entry.id,
      label: value.label,
      x1: x,
      y1: y,
      x2: x + boxW,
      y2: y + boxH,
    }];
  });

  const polygons = payload.result.flatMap((entry) => {
    if (entry.type !== "polygonlabels") return [];
    return [{
      id: entry.id,
      label: entry.value.label,
      points: entry.value.points.flat(),
    }];
  });

  return {
    image_id: imageId,
    width,
    height,
    boxes,
    polygons,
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
      chunk.map((item) => uploadSingleItem(datasetId, item, onProgress)),
    );

    for (const entry of chunkResults) {
      if (entry) uploaded.push(entry);
    }

    // 批间隔：避免整批请求在 1 秒内打满后端 API 限流配额（429）
    if (i + UPLOAD_TRANSFER_BATCH_SIZE < items.length) {
      await sleep(UPLOAD_BACKEND_BATCH_MS);
    }
  }

  return uploaded;
}

/** 单张图片完整上传流程：上传 → 标注 → 预签名。撞上 429 时按 Retry-After 退避重试，直到成功或超限。 */
async function uploadSingleItem(
  datasetId: string,
  item: UploadFileItem,
  onProgress: (id: string, patch: Partial<UploadFileItem>) => void,
): Promise<ServerUploadedItem | null> {
  try {
    onProgress(item.id, { status: "uploading", progress: 10 });

    const { image_id, task_id } = await withRateLimitRetry(
      () => uploadDatasetImage(datasetId, item.file),
      () => onProgress(item.id, { status: "throttled", progress: 5 }),
    );
    onProgress(item.id, { status: "uploading", progress: 70 });

    if (item.annotationPayload) {
      const imageSize = await readImageNaturalSize(item.file);
      const payload = importedPayloadToAnnotationPayload(
        image_id,
        item.annotationPayload,
        imageSize ?? undefined,
      );
      await withRateLimitRetry(
        () => saveAnnotations(datasetId, payload),
        () => onProgress(item.id, { status: "throttled", progress: 5 }),
      );
    }

    const presign = await withRateLimitRetry(
      () => presignDatasetImage(datasetId, image_id),
      () => onProgress(item.id, { status: "throttled", progress: 5 }),
    );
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
}

/** 每张图片 429 退避的最大重试次数（每次等待 ≥1s，约 2 小时上限，实际窗口恢复后即成功） */
export const UPLOAD_MAX_RETRY_ON_429 = 120;

/** 退避等待的随机抖动上限（毫秒），避免整批请求同时醒来同时撞墙 */
const UPLOAD_RETRY_JITTER_MS = 800;

/**
 * 429 感知重试包装：执行 run()，若抛出的错误是后端限流（HTTP 429），
 * 等待 Retry-After（响应头，后端已返回）后再试，最多 UPLOAD_MAX_RETRY_ON_429 次；
 * 非 429 错误立即抛出。
 */
export async function withRateLimitRetry<T>(
  run: () => Promise<T>,
  onThrottle?: () => void,
): Promise<T> {
  let attempt = 0;
  for (;;) {
    try {
      return await run();
    } catch (err) {
      const retry = retryAfterSeconds(err);
      if (retry == null || attempt >= UPLOAD_MAX_RETRY_ON_429) throw err;
      attempt += 1;
      onThrottle?.();
      await sleep(retry * 1000 + Math.random() * UPLOAD_RETRY_JITTER_MS);
    }
  }
}

/** 从 axios 错误中读取 429 的 Retry-After 秒数；非 429 返回 null */
export function retryAfterSeconds(err: unknown): number | null {
  if (!axios.isAxiosError(err)) return null;
  if (err.response?.status !== 429) return null;
  const raw = err.response.headers?.["retry-after"] as string | undefined;
  const secs = Number(raw);
  return Number.isFinite(secs) && secs > 0 ? secs : 1;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

export async function resolveUploadDataset(
  projectId: string,
  projectName: string,
): Promise<{ datasetId: string }> {
  const dataset = await ensureDatasetForProject(projectId, projectName);
  return { datasetId: dataset.id };
}
