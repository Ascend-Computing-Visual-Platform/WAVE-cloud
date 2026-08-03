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
