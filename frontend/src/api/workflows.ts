import { api, unwrapApi } from "@/api/client";
import type { ApiEnvelope } from "@/types/api";

export type WorkflowSummary = {
  id: string;
  url_slug: string;
  name: string;
  folder_id?: number | null;
  updated_at: string | null;
  input_count: number;
  step_count: number;
};

export async function listWorkflows(workspaceId?: string | null): Promise<WorkflowSummary[]> {
  const params = workspaceId ? { workspace_id: workspaceId } : undefined;
  return unwrapApi(api.get<ApiEnvelope<WorkflowSummary[]>>("/workflows/", { params }));
}

export async function createWorkflow(
  name?: string,
  workspaceId?: string | null,
): Promise<WorkflowSummary> {
  return unwrapApi(
    api.post<ApiEnvelope<WorkflowSummary>>("/workflows/", {
      name,
      workspace_id: workspaceId ?? undefined,
    }),
  );
}

export async function deleteWorkflow(urlSlug: string): Promise<void> {
  await unwrapApi(api.delete<ApiEnvelope<{ deleted: boolean }>>(`/workflows/${urlSlug}`));
}

export async function updateWorkflowMeta(
  urlSlug: string,
  body: { name?: string; url_slug?: string; folder_id?: number },
): Promise<WorkflowSummary> {
  return unwrapApi(
    api.patch<ApiEnvelope<WorkflowSummary>>(`/workflows/${urlSlug}`, body),
  );
}
