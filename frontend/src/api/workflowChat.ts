<<<<<<< Updated upstream
import { api, isMockEnabled, unwrapApi } from "@/api/client";
import type { ApiEnvelope } from "@/types/api";
import type { WorkflowSpec } from "@/types/workspace";

const DEFAULT: WorkflowSpec = {
  version: "1.0",
  inputs: [{ type: "WorkflowImage", name: "image" }],
  steps: [],
  outputs: [],
=======
import { api, unwrapApi } from "@/api/client";
import type { WorkflowDefinition } from "@/types/workflow";

export type ChatApiResponse = {
  reply: string;
  updatedWorkflow?: WorkflowDefinition;
  session_id?: string;
>>>>>>> Stashed changes
};

export async function sendWorkflowChat(
  message: string,
<<<<<<< Updated upstream
  workflow: WorkflowSpec,
): Promise<{ reply: string; updatedWorkflow?: WorkflowSpec }> {
  if (isMockEnabled()) {
    const steps = [...workflow.steps];
    if (message.includes("检测")) {
      steps.push({
        type: "roboflow_core/object_detection@v1",
        name: "detection",
        inputs: { image: "$inputs.image" },
      });
    }
    return {
      reply: "（Mock）已更新工作流。",
      updatedWorkflow: { ...workflow, steps },
    };
  }
  return unwrapApi(
    api.post<ApiEnvelope<{ reply: string; updatedWorkflow?: WorkflowSpec }>>(
      "/workflows/chat",
      { message, workflow },
    ),
  );
}

export async function loadWorkflow(urlSlug: string): Promise<WorkflowSpec> {
  if (isMockEnabled()) return DEFAULT;
  return unwrapApi(api.get<ApiEnvelope<WorkflowSpec>>(`/workflows/${urlSlug}`));
}

export async function saveWorkflow(
  urlSlug: string,
  spec: WorkflowSpec,
  name?: string,
): Promise<void> {
  if (isMockEnabled()) return;
  await unwrapApi(
    api.post<ApiEnvelope<{ saved: boolean }>>(`/workflows/${urlSlug}`, {
      spec,
      name,
    }),
  );
}
=======
  currentWorkflow?: WorkflowDefinition,
  sessionId?: string,
): Promise<ChatApiResponse> {
  return unwrapApi(
    api.post("/chat", {
      message,
      currentWorkflow,
      session_id: sessionId,
    }),
  );
}

export async function loadWorkflow(id: string): Promise<WorkflowDefinition> {
  const data = await unwrapApi<{ workflow: WorkflowDefinition }>(
    api.get(`/workflow/${encodeURIComponent(id)}`),
  );
  return data.workflow;
}

export async function saveWorkflow(
  workflow: WorkflowDefinition,
  opts?: { name?: string; project_id?: number },
): Promise<{ status: string; id: string }> {
  return unwrapApi(api.post("/workflow/save", { workflow, ...opts }));
}
>>>>>>> Stashed changes
