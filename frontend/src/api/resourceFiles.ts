import { api, unwrapApi } from "@/api/client";

export type ResourceFile = {
  id: string;
  resource_type?: string | null;
  resource_id?: string | null;
  storage_backend?: string | null;
  storage_key?: string | null;
  filename?: string | null;
  content_type?: string | null;
  size_bytes?: number;
  created_at?: string | null;
};

export async function listResourceFiles(params?: {
  resource_type?: string;
  resource_id?: string;
}): Promise<ResourceFile[]> {
  return unwrapApi(api.get("/resource-files", { params }));
}
