import { api, isMockEnabled, unwrapApi } from "@/api/client";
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
  DatasetImageItem,
  DatasetItem,
  PresignResponse,
} from "@/types/api";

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
  return unwrapApi(api.get<ApiEnvelope<DatasetItem[]>>("/datasets/"));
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
  return unwrapApi(api.post<ApiEnvelope<DatasetItem>>("/datasets/", { name, label_config, wave_project_id }));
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

export async function exportDatasetAnnotations(datasetId: string, format: "json" | "coco" = "json"): Promise<unknown> {
  if (isMockEnabled()) {
    const res = await mockExportAnnotations(datasetId, format);
    if (!res.ok) throw new Error(res.error);
    return res.data;
  }
  return unwrapApi(api.get<ApiEnvelope<unknown>>(`/datasets/${datasetId}/export`, { params: { format } }));
}

/** 通过项目 ID 查找关联的数据集 */
export async function findDatasetByProjectId(projectId: number | string): Promise<DatasetItem | null> {
  const datasets = await listDatasets();
  return datasets.find((d) => String(d.wave_project_id) === String(projectId)) ?? null;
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
