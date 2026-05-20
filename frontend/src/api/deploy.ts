import { api, unwrapApi } from "@/api/client";

export async function listDeployKeys(): Promise<Array<{ id: string; key: string; label: string }>> {
  return unwrapApi(api.get("/deploy/keys"));
}

export async function createDeployKey(): Promise<{ id: string; key: string; label: string }> {
  return unwrapApi(api.post("/deploy/keys"));
}

export async function runInference(file: File, modelId?: string): Promise<{
  predictions: Array<Record<string, unknown>>;
  model_id: string;
}> {
  const form = new FormData();
  form.append("file", file);
  return unwrapApi(
    api.post("/deploy/inference", form, {
      params: modelId ? { model_id: modelId } : undefined,
      headers: { "Content-Type": "multipart/form-data" },
    }),
  );
}
