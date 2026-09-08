import { api, isMockEnabled, resolveMediaUrl, unwrapApi } from "@/api/client";
import {
  mockCreateDataset,
  mockDatasets,
  mockExportAnnotations,
  mockListDatasetImages,
  mockListTasks,
  mockPatchTask,
  mockPresign,
  mockSaveAnnotations,
  mockUploadDatasetImage,
} from "@/mocks/mockApi";
import type {
  AnnotationPayload,
  AnnotationTaskItem,
  ApiEnvelope,
  DatasetBrowseResult,
  DatasetImageItem,
  DatasetItem,
  PresignResponse,
} from "@/types/api";

export type DatasetBrowseParams = {
  projectSlug?: string;
  q?: string;
  filename?: string;
  split?: string;
  tag?: string;
  class?: string;
  sort?: "newest" | "oldest" | "name";
  page?: number;
  pageSize?: number;
};

export type DatasetDetail = DatasetItem & {
  label_config?: { labels?: string[] } | null;
  wave_project_id?: number | null;
};

export async function getDataset(datasetId: string): Promise<DatasetDetail> {
  if (isMockEnabled()) {
    const res = await mockDatasets();
    if (!res.ok) throw new Error(res.error);
    const found = res.data.find((d) => d.id === datasetId);
    if (!found) throw new Error("数据集不存在");
    return { ...found, label_config: null, wave_project_id: null };
  }
  return unwrapApi(api.get<ApiEnvelope<DatasetDetail>>(`/datasets/${datasetId}`));
}

export async function listDatasets(): Promise<DatasetItem[]> {
  if (isMockEnabled()) {
    const res = await mockDatasets();
    if (!res.ok) throw new Error(res.error);
    return res.data;
  }
  return unwrapApi(api.get<ApiEnvelope<DatasetItem[]>>("/datasets"));
}

export async function createDataset(
  name: string,
  label_config?: { labels: string[] },
  wave_project_id?: number,
): Promise<DatasetItem> {
  if (isMockEnabled()) {
    const res = await mockCreateDataset(name, label_config);
    if (!res.ok) throw new Error(res.error);
    return res.data;
  }
  return unwrapApi(api.post<ApiEnvelope<DatasetItem>>("/datasets", { name, label_config, wave_project_id }));
}

/** 数据集浏览 — 筛选维度、过滤后的图片与分页 */
export async function browseDatasetImages(
  datasetId: string,
  params: DatasetBrowseParams = {},
): Promise<DatasetBrowseResult> {
  const query: Record<string, string | number> = {};
  if (params.projectSlug) query.project_slug = params.projectSlug;
  if (params.q) query.q = params.q;
  if (params.filename) query.filename = params.filename;
  if (params.split) query.split = params.split;
  if (params.tag) query.tag = params.tag;
  if (params.class) query.class = params.class;
  if (params.sort) query.sort = params.sort;
  if (params.page) query.page = params.page;
  if (params.pageSize) query.page_size = Math.min(params.pageSize, 100);

  return unwrapApi(
    api.get<ApiEnvelope<DatasetBrowseResult>>(`/datasets/${datasetId}/browse`, { params: query }),
  );
}

export async function listDatasetImages(datasetId: string): Promise<DatasetImageItem[]> {
  if (isMockEnabled()) {
    const res = await mockListDatasetImages(datasetId);
    if (!res.ok) throw new Error(res.error);
    return res.data;
  }
  return unwrapApi(api.get<ApiEnvelope<DatasetImageItem[]>>(`/datasets/${datasetId}/images`));
}

export async function uploadDatasetImage(datasetId: string, file: File): Promise<{ image_id: string; task_id: string }> {
  if (isMockEnabled()) {
    const res = await mockUploadDatasetImage(datasetId, file.name);
    if (!res.ok) throw new Error(res.error);
    return res.data;
  }
  const fd = new FormData();
  fd.set("file", file);
  const relativePath = (file as File & { webkitRelativePath?: string }).webkitRelativePath
    ?.trim()
    .replaceAll("\\", "/");
  if (relativePath) fd.set("relative_path", relativePath);
  return unwrapApi(api.post<ApiEnvelope<{ image_id: string; task_id: string }>>(`/datasets/${datasetId}/images`, fd));
}

export async function presignDatasetImage(datasetId: string, imageId: string): Promise<PresignResponse> {
  if (isMockEnabled()) {
    const res = await mockPresign(datasetId, imageId);
    if (!res.ok) throw new Error(res.error);
    return res.data;
  }
  return unwrapApi(api.get<ApiEnvelope<PresignResponse>>(`/datasets/${datasetId}/images/${imageId}/presign`));
}

/** 批量获取图片的预签名 URL */
export async function batchPresignImages(
  datasetId: string,
  imageIds: string[],
): Promise<Record<string, string>> {
  if (imageIds.length === 0) return {};
  const urls: Record<string, string> = {};
  // fetch in parallel batches of 10
  const batchSize = 10;
  for (let i = 0; i < imageIds.length; i += batchSize) {
    const batch = imageIds.slice(i, i + batchSize);
    const results = await Promise.allSettled(
      batch.map((id) => presignDatasetImage(datasetId, id)),
    );
    results.forEach((r, j) => {
      if (r.status === "fulfilled") urls[batch[j]!] = resolveMediaUrl(r.value.url);
    });
  }
  return urls;
}

export type AutoAnnotationDetection = {
  id: string;
  label: string;
  confidence: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
};

export type AutoAnnotationImage = {
  image_id: string;
  filename: string;
  width: number;
  height: number;
  detections: AutoAnnotationDetection[];
};

export type AutoAnnotationResult = {
  images: AutoAnnotationImage[];
  model: string | null;
  confidence: number;
  iou: number;
  review_required: boolean;
};

export async function autoAnnotateImages(
  datasetId: string,
  imageIds: string[],
  options: { confidence?: number; iou?: number } = {},
): Promise<AutoAnnotationResult> {
  if (isMockEnabled()) {
    return {
      images: [],
      model: "mock",
      confidence: options.confidence ?? 0.25,
      iou: options.iou ?? 0.45,
      review_required: true,
    };
  }
  return unwrapApi(
    api.post<ApiEnvelope<AutoAnnotationResult>>(`/datasets/${datasetId}/auto-annotate`, {
      image_ids: imageIds,
      confidence: options.confidence ?? 0.25,
      iou: options.iou ?? 0.45,
    }),
  );
}

export async function saveAnnotations(datasetId: string, payload: AnnotationPayload): Promise<void> {
  if (isMockEnabled()) {
    const res = await mockSaveAnnotations(datasetId, payload);
    if (!res.ok) throw new Error(res.error);
    return;
  }
  await unwrapApi(
    api.post<ApiEnvelope<{ saved: true }>>(`/datasets/${datasetId}/annotations`, payload),
  );
}

export async function listAnnotationTasks(datasetId: string): Promise<AnnotationTaskItem[]> {
  if (isMockEnabled()) {
    const res = await mockListTasks(datasetId);
    if (!res.ok) throw new Error(res.error);
    return res.data;
  }
  return unwrapApi(api.get<ApiEnvelope<AnnotationTaskItem[]>>(`/datasets/${datasetId}/tasks`));
}

export async function patchAnnotationTask(
  datasetId: string,
  taskId: string,
  body: { status?: AnnotationTaskItem["status"] },
): Promise<void> {
  if (isMockEnabled()) {
    const res = await mockPatchTask(datasetId, taskId, body.status);
    if (!res.ok) throw new Error(res.error);
    return;
  }
  await unwrapApi(api.patch<ApiEnvelope<{ id: string; status: string }>>(`/datasets/${datasetId}/tasks/${taskId}`, body));
}

export type DatasetExportFormat = "json" | "coco" | "xml";

export async function exportDatasetAnnotations(
  datasetId: string,
  format: DatasetExportFormat = "json",
): Promise<unknown> {
  if (isMockEnabled()) {
    if (format === "xml") {
      return new Blob([], { type: "application/zip" });
    }
    const res = await mockExportAnnotations(datasetId, format);
    if (!res.ok) throw new Error(res.error);
    return res.data;
  }
  if (format === "xml") {
    const response = await api.get<Blob>(`/datasets/${datasetId}/export`, {
      params: { format },
      responseType: "blob",
    });
    return response.data;
  }
  return unwrapApi(api.get<ApiEnvelope<unknown>>(`/datasets/${datasetId}/export`, { params: { format } }));
}

/** 批量获取图片标注数据 */
export async function queryDatasetAnnotations(
  datasetId: string,
  imageIds: string[],
  projectSlug?: string,
): Promise<Record<string, unknown>> {
  if (imageIds.length === 0) return {};
  const data = await unwrapApi(
    api.post<ApiEnvelope<{ annotations: Record<string, unknown> }>>(
      `/datasets/${datasetId}/images/annotations/query`,
      { image_ids: imageIds, project_slug: projectSlug },
    ),
  );
  return data.annotations;
}

/** 批量检查图片的标注状态（数据库 + 外部标注文件） */
export async function checkAnnotationStatus(
  datasetId: string,
  imageIds: string[],
): Promise<Record<string, { annotated: boolean; source: "database" | "file" | "none"; format?: string }>> {
  return unwrapApi(
    api.post<ApiEnvelope<Record<string, { annotated: boolean; source: "database" | "file" | "none"; format?: string }>>>(
      `/datasets/${datasetId}/annotation-status`,
      { image_ids: imageIds },
    ),
  );
}

/** 批量添加/替换/移除图片标签 */
export async function bulkUpdateTags(
  datasetId: string,
  imageIds: string[],
  tags: string[],
  mode: "add" | "replace" | "remove" = "add",
  projectSlug?: string,
): Promise<{ updated: number }> {
  return unwrapApi(
    api.post<ApiEnvelope<{ updated: number }>>(
      `/datasets/${datasetId}/images/tags`,
      { image_ids: imageIds, tags, mode, project_slug: projectSlug },
    ),
  );
}

/** 批量更新图片元数据 */
export async function bulkUpdateMetadata(
  datasetId: string,
  imageIds: string[],
  metadata: Record<string, unknown>,
  projectSlug?: string,
): Promise<{ updated: number }> {
  return unwrapApi(
    api.post<ApiEnvelope<{ updated: number }>>(
      `/datasets/${datasetId}/images/metadata`,
      { image_ids: imageIds, metadata, project_slug: projectSlug },
    ),
  );
}

/** 批量设置图片的数据集划分 */
export async function bulkUpdateSplit(
  datasetId: string,
  imageIds: string[],
  split: "train" | "val" | "test" | "unlabeled",
  projectSlug?: string,
): Promise<{ updated: number; split: string }> {
  return unwrapApi(
    api.post<ApiEnvelope<{ updated: number; split: string }>>(
      `/datasets/${datasetId}/images/split`,
      { image_ids: imageIds, split, project_slug: projectSlug },
    ),
  );
}

/** 批量标记图片为空图 */
export async function bulkMarkEmpty(
  datasetId: string,
  imageIds: string[],
  isEmpty: boolean = true,
  projectSlug?: string,
): Promise<{ updated: number; is_empty: boolean }> {
  return unwrapApi(
    api.post<ApiEnvelope<{ updated: number; is_empty: boolean }>>(
      `/datasets/${datasetId}/images/empty`,
      { image_ids: imageIds, is_empty: isEmpty, project_slug: projectSlug },
    ),
  );
}

/** 批量删除图片 */
export async function bulkDeleteImages(
  datasetId: string,
  imageIds: string[],
  projectSlug?: string,
): Promise<{ deleted: number }> {
  return unwrapApi(
    api.delete<ApiEnvelope<{ deleted: number }>>(
      `/datasets/${datasetId}/images`,
      { data: { image_ids: imageIds, project_slug: projectSlug } },
    ),
  );
}

/** 获取数据集分析统计（从后端实时计算） */
export type DatasetAnalyticsResponse = {
  datasetId: string;
  generatedAt: string;
  imageCount: number;
  annotationCount: number;
  avgAnnotationsPerImage: number;
  classCount: number;
  missingAnnotations: number;
  nullExamples: number;
  avgImageSizeMP: number;
  minImageSizeMP: number;
  maxImageSizeMP: number;
  medianWidth: number;
  medianHeight: number;
  medianRatio: "tall" | "wide" | "square";
  classes: Array<{ name: string; count: number; train: number; valid: number; test: number }>;
  sizes: Array<{ label: string; count: number; percentage: number }>;
  aspectRatios: Array<{ label: string; count: number; percentage: number }>;
  annotationHistogram: Array<{ annotationCount: number; frequency: number }>;
  heatmap: {
    cells: Array<{ col: number; row: number; count: number }>;
    cols: number;
    rows: number;
    cellImageMap: Record<string, string[]>;
    legend: { min: number; q1: number; median: number; q3: number; max: number };
  } | null;
  scatterPoints: Array<{ width: number; height: number; imageId: string; imageName: string; split: string }>;
};

export async function fetchDatasetAnalytics(
  datasetId: string,
  projectSlug?: string,
): Promise<DatasetAnalyticsResponse> {
  const params: Record<string, string> = {};
  if (projectSlug) params.project_slug = projectSlug;
  return unwrapApi(
    api.get<ApiEnvelope<DatasetAnalyticsResponse>>(`/datasets/${datasetId}/analytics`, { params }),
  );
}

/** 通过项目 ID 查找关联的数据集 */
export async function findDatasetByProjectId(projectId: number | string): Promise<DatasetItem | null> {
  const datasets = await listDatasets();
  const matches = datasets.filter((d) => String(d.wave_project_id) === String(projectId));
  if (matches.length === 0) return null;
  return matches.reduce((best, current) =>
    (current.image_count ?? 0) > (best.image_count ?? 0) ? current : best,
  );
}

/** 获取或创建与项目关联的数据集 */
export async function ensureDatasetForProject(
  projectId: number | string,
  projectName: string,
): Promise<DatasetItem> {
  const existing = await findDatasetByProjectId(projectId);
  if (existing) return existing;
  return createDataset(projectName, undefined, Number(projectId));
}

export async function deleteDataset(datasetId: string): Promise<{ id: string; deleted: boolean; images_deleted: number; files_deleted: number }> {
  return unwrapApi(api.delete<ApiEnvelope<{ id: string; deleted: boolean; images_deleted: number; files_deleted: number }>>(`/datasets/${datasetId}`));
}
