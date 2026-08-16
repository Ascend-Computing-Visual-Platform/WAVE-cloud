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
  spec?: unknown;
};

export type WorkflowValidationResult = {
  valid: boolean;
  errors: string[];
  step_count: number;
  registered_handlers: string[];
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

// ---------------------------------------------------------------------------
// 工作流运行 / 单步调试 / 校验
// ---------------------------------------------------------------------------

export type WorkflowRunResult = {
  run_id: string;
  workflow_name: string;
  status: "pending" | "running" | "completed" | "failed";
  steps: Array<{
    step_name: string;
    step_type: string;
    status: string;
    inputs: Record<string, unknown>;
    outputs: Record<string, unknown>;
    error?: string | null;
    duration_ms: number;
  }>;
  final_outputs: Record<string, unknown>;
  total_duration_ms: number;
};

export async function runSavedWorkflow(
  urlSlug: string,
  inputData: Record<string, unknown> = {},
): Promise<WorkflowRunResult> {
  return unwrapApi(
    api.post<ApiEnvelope<WorkflowRunResult>>(`/workflows/${urlSlug}/run`, {
      input_data: inputData,
    }),
  );
}

/** Backward-compatible name used by the optimized frontend branch. */
export async function runWorkflow(
  urlSlug: string,
  inputData: Record<string, unknown> = {},
): Promise<WorkflowRunResult> {
  return runSavedWorkflow(urlSlug, inputData);
}

export type WorkflowStepRunResult = {
  step_name: string;
  step_type: string;
  status: string;
  inputs?: unknown;
  outputs?: unknown;
  error?: string | null;
};

export async function runWorkflowStep(
  urlSlug: string,
  stepName: string,
  inputData?: Record<string, unknown>,
): Promise<WorkflowStepRunResult> {
  return unwrapApi(
    api.post<ApiEnvelope<WorkflowStepRunResult>>(`/workflows/${urlSlug}/run/step`, {
      step_name: stepName,
      input_data: inputData ?? null,
    }),
  );
}

export async function validateWorkflow(urlSlug: string): Promise<WorkflowValidationResult> {
  return unwrapApi(api.post<ApiEnvelope<WorkflowValidationResult>>(`/workflows/${urlSlug}/validate`));
}
