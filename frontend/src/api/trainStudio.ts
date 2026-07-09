import { api, unwrapApi } from "@/api/client";
import type { ApiEnvelope } from "@/types/api";
import type {
  DryRunCommand,
  PipelinePreview,
  TaskSpecPayload,
  TaskTemplate,
  YoloDatasetCheck,
} from "@/types/taskSpec";

export async function listTaskTemplates(): Promise<TaskTemplate[]> {
  return unwrapApi(api.get<ApiEnvelope<TaskTemplate[]>>("/task-templates"));
}

export async function validateTaskSpec(
  taskSpec: TaskSpecPayload,
): Promise<{ valid: true; task_spec: TaskSpecPayload; warnings: string[] }> {
  return unwrapApi(
    api.post<ApiEnvelope<{ valid: true; task_spec: TaskSpecPayload; warnings: string[] }>>(
      "/task-specs/validate",
      taskSpec,
    ),
  );
}

export async function validateYoloDataset(localPath: string): Promise<YoloDatasetCheck> {
  return unwrapApi(
    api.post<ApiEnvelope<YoloDatasetCheck>>("/task-specs/validate-yolo", {
      local_path: localPath,
    }),
  );
}

export async function previewPipeline(taskSpec: TaskSpecPayload): Promise<PipelinePreview> {
  return unwrapApi(
    api.post<ApiEnvelope<PipelinePreview>>("/pipelines/preview", taskSpec),
  );
}

export async function generateDryRun(taskSpec: TaskSpecPayload): Promise<DryRunCommand> {
  return unwrapApi(api.post<ApiEnvelope<DryRunCommand>>("/pipelines/dry-run", taskSpec));
}
