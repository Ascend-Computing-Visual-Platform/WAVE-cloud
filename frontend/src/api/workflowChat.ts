import { api, isMockEnabled, unwrapApi } from "@/api/client";
import type { ApiEnvelope } from "@/types/api";
import type { WorkflowSpec } from "@/types/workspace";

const DEFAULT: WorkflowSpec = {
  version: "1.0",
  inputs: [{ type: "WorkflowImage", name: "image" }],
  steps: [],
  outputs: [],
};

export type WorkflowChoiceOption = {
  label: string;
  value: string;
  description?: string;
  recommended?: boolean;
};

export type WorkflowChoiceInteraction = {
  type: "choice";
  id: string;
  question: string;
  options: WorkflowChoiceOption[];
};

export type WorkflowChatHistoryItem = {
  role: "user" | "assistant";
  content: string;
  interaction?: WorkflowChoiceInteraction;
};

export type WorkflowChatResponse = {
  reply: string;
  recommendations?: string[];
  interaction?: WorkflowChoiceInteraction;
  updatedWorkflow?: WorkflowSpec;
};

export async function sendWorkflowChat(
  message: string,
  workflow: WorkflowSpec,
  history: WorkflowChatHistoryItem[] = [],
): Promise<WorkflowChatResponse> {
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
    api.post<ApiEnvelope<WorkflowChatResponse>>(
      "/workflows/chat",
      { message, workflow, history },
    ),
  );
}

export async function loadWorkflow(urlSlug: string): Promise<WorkflowSpec> {
  if (isMockEnabled()) {
    if (urlSlug === "mock-safety-workflow") {
      return {
        version: "1.0",
        inputs: [{ type: "WorkflowImage", name: "image" }],
        steps: [
          {
            type: "roboflow_core/object_detection@v1",
            name: "helmet_detection",
            inputs: { image: "$inputs.image", confidence: 0.4 },
          },
          {
            type: "roboflow_core/filter@v1",
            name: "missing_helmet_filter",
            inputs: { predictions: "$steps.helmet_detection.predictions" },
          },
          {
            type: "wave/vision_event@v1",
            name: "safety_alert",
            inputs: { predictions: "$steps.missing_helmet_filter.predictions" },
          },
        ],
        outputs: [
          {
            type: "WorkflowImage",
            name: "visualization",
            selector: "$steps.helmet_detection.visualization",
          },
        ],
      };
    }
    return DEFAULT;
  }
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

export type WorkflowMarketplacePublication = {
  asset_id: string;
  url_slug: string;
  status: "published";
  visibility: "public";
};

export async function publishWorkflowToMarketplace(
  urlSlug: string,
): Promise<WorkflowMarketplacePublication> {
  return unwrapApi(
    api.post<ApiEnvelope<WorkflowMarketplacePublication>>(
      `/workflows/${encodeURIComponent(urlSlug)}/publish`,
    ),
  );
}
