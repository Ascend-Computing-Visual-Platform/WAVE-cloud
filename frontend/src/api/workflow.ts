import { api, isMockEnabled, unwrapApi } from "@/api/client";
import { mockValidateWorkflow } from "@/mocks/mockApi";
import type { ApiEnvelope, WorkflowValidateResponse } from "@/types/api";

export type WorkflowBody = {
  nodes: Array<{ id: string; type?: string; inputs?: Record<string, unknown>; outputs?: Record<string, unknown> }>;
  edges: Array<{ id?: string; source: string; target: string; sourceHandle?: string; targetHandle?: string }>;
};

export async function validateWorkflow(body: WorkflowBody): Promise<WorkflowValidateResponse> {
  if (isMockEnabled()) {
    const res = await mockValidateWorkflow(body);
    if (!res.ok) throw new Error(res.error);
    return res.data;
  }
  return unwrapApi(api.post<ApiEnvelope<WorkflowValidateResponse>>("/model/workflow/validate", body));
}
