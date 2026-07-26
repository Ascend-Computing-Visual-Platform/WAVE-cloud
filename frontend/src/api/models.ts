import { api, isMockEnabled, unwrapApi } from "@/api/client";
import { mockListModels, mockUploadModel } from "@/mocks/mockApi";
import type { ApiEnvelope, ModelFileItem, PresignResponse } from "@/types/api";

export async function listModels(): Promise<ModelFileItem[]> {
  if (isMockEnabled()) {
    const res = await mockListModels();
    if (!res.ok) throw new Error(res.error);
    return res.data;
  }
  return unwrapApi(api.get<ApiEnvelope<ModelFileItem[]>>("/models/"));
}

export async function uploadModelFile(file: File): Promise<ModelFileItem> {
  if (isMockEnabled()) {
    const res = await mockUploadModel(file.name, file.size);
    if (!res.ok) throw new Error(res.error);
    return res.data;
  }
  const fd = new FormData();
  fd.set("file", file);
  return unwrapApi(api.post<ApiEnvelope<ModelFileItem>>("/models/upload", fd));
}

export async function presignModelDownload(modelId: string): Promise<PresignResponse> {
  if (isMockEnabled()) {
    return { url: `https://example.com/models/${modelId}`, expires_at: new Date(Date.now() + 3600_000).toISOString() };
  }
  return unwrapApi(api.get<ApiEnvelope<PresignResponse>>(`/models/${modelId}/presign-download`));
}

export async function deleteModel(modelId: string): Promise<{ id: string; deleted: boolean; files_deleted: number }> {
  return unwrapApi(api.delete<ApiEnvelope<{ id: string; deleted: boolean; files_deleted: number }>>(`/models/${modelId}`));
}
