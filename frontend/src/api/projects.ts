import { api, isMockEnabled, unwrapApi } from "@/api/client";
import type { ApiEnvelope } from "@/types/api";
import type { ProjectSummary } from "@/types/workspace";

export async function listProjects(workspaceId?: string): Promise<ProjectSummary[]> {
  if (isMockEnabled()) {
    return [
      {
        id: "proj-1",
        workspace_id: "ws-mock-1",
        name: "示例检测项目",
        type: "object-detection",
        updated_at: new Date().toISOString(),
      },
    ];
  }
  const params = workspaceId ? { workspace_id: workspaceId } : {};
  return unwrapApi(api.get<ApiEnvelope<ProjectSummary[]>>("/projects/", { params }));
}

export async function createProject(
  name: string,
  workspaceId?: string,
): Promise<ProjectSummary> {
  if (isMockEnabled()) {
    return {
      id: `proj-${Date.now()}`,
      workspace_id: workspaceId ?? "ws-mock-1",
      name,
      type: "object-detection",
      updated_at: new Date().toISOString(),
    };
  }
  return unwrapApi(
    api.post<ApiEnvelope<ProjectSummary>>("/projects/", {
      name,
      workspace_id: workspaceId,
    }),
  );
}
