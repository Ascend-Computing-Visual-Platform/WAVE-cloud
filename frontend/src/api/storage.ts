import { api, unwrapApi } from "@/api/client";
import type { ApiEnvelope } from "@/types/api";

export type ObsStorageConfiguration = {
  configured: boolean;
  provider: string;
  obs_url: string | null;
  updated_at: string | null;
};

export async function getObsStorageConfiguration(): Promise<ObsStorageConfiguration> {
  return unwrapApi(
    api.get<ApiEnvelope<ObsStorageConfiguration>>("/storage/obs"),
  );
}

export async function saveObsStorageConfiguration(payload: {
  obs_url: string;
  access_key: string;
  secret_key: string;
}): Promise<ObsStorageConfiguration> {
  return unwrapApi(
    api.put<ApiEnvelope<ObsStorageConfiguration>>("/storage/obs", payload),
  );
}

export async function deleteObsStorageConfiguration(): Promise<void> {
  await api.delete("/storage/obs");
}

export type StoredObjectResult = {
  key: string;
  backend: string;
  size_bytes: number;
  sha256: string;
};

export async function uploadStorageObject(
  file: File,
  key: string,
): Promise<StoredObjectResult> {
  const body = new FormData();
  body.append("file", file);
  return unwrapApi(
    api.post<ApiEnvelope<StoredObjectResult>>("/storage/objects", body, {
      params: { key },
      headers: { "Content-Type": "multipart/form-data" },
    }),
  );
}

export async function deleteStorageObject(key: string): Promise<void> {
  await api.delete("/storage/objects", { params: { key } });
}
