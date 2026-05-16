import { api, isMockEnabled, unwrapApi } from "@/api/client";
import { mockListCodeArtsRepos } from "@/mocks/mockApi";
import type { ApiEnvelope, CodeArtsRepoItem } from "@/types/api";

export async function listCodeArtsRepos(): Promise<CodeArtsRepoItem[]> {
  if (isMockEnabled()) {
    const res = await mockListCodeArtsRepos();
    if (!res.ok) throw new Error(res.error);
    return res.data;
  }
  return unwrapApi(api.get<ApiEnvelope<CodeArtsRepoItem[]>>("/train/repos"));
}

export async function createCodeArtsBinding(body: {
  name: string;
  repo_url: string;
  default_branch?: string;
  project_id?: string;
}): Promise<{ id: string }> {
  if (isMockEnabled()) {
    return { id: `ca-${Date.now()}` };
  }
  return unwrapApi(api.post<ApiEnvelope<{ id: string }>>("/train/repos", body));
}
