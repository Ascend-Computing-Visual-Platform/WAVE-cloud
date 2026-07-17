import { api, unwrapApi } from "@/api/client";
import type { ApiEnvelope } from "@/types/api";
import type {
  AutoDLWalletBalance,
  BillingAccount,
  ComputeChip,
  ComputeMarketProvider,
  ComputeQuote,
  ComputeProviderStatus,
  ComputeSession,
  ComputeSku,
  DryRunCommand,
  PipelineJobCreateResult,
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

export async function createPipelineJob(
  taskSpec: TaskSpecPayload,
): Promise<PipelineJobCreateResult> {
  return unwrapApi(
    api.post<ApiEnvelope<PipelineJobCreateResult>>("/pipelines/jobs", taskSpec),
  );
}

export async function listComputeSkus(params?: {
  provider?: ComputeMarketProvider;
  chip?: ComputeChip;
}): Promise<ComputeSku[]> {
  return unwrapApi(api.get<ApiEnvelope<ComputeSku[]>>("/compute/skus", { params }));
}

export async function getComputeAccount(): Promise<BillingAccount> {
  return unwrapApi(api.get<ApiEnvelope<BillingAccount>>("/compute/account"));
}

export async function getComputeProviderStatus(chip: ComputeChip): Promise<ComputeProviderStatus> {
  return unwrapApi(
    api.get<ApiEnvelope<ComputeProviderStatus>>("/compute/providers/status", {
      params: { chip },
    }),
  );
}

export async function getAutoDLWalletBalance(): Promise<AutoDLWalletBalance> {
  return unwrapApi(
    api.get<ApiEnvelope<AutoDLWalletBalance>>("/compute/autodl/wallet"),
  );
}

export async function grantMockBalance(amountCny: number): Promise<BillingAccount> {
  return unwrapApi(
    api.post<ApiEnvelope<BillingAccount>>("/compute/account/dev-grant", {
      amount_cny: amountCny,
    }),
  );
}

export async function quoteCompute(
  taskSpec: TaskSpecPayload,
  provider: ComputeMarketProvider,
  chip: ComputeChip,
  maxHours: number | null,
): Promise<ComputeQuote> {
  return unwrapApi(
    api.post<ApiEnvelope<ComputeQuote>>("/compute/quote", {
      task_spec: taskSpec,
      provider,
      chip,
      max_hours: maxHours,
    }),
  );
}

export async function createComputeSession(body: {
  taskSpec: TaskSpecPayload;
  skuId: string;
  maxHours: number;
  jobId?: string | null;
}): Promise<ComputeSession> {
  return unwrapApi(
    api.post<ApiEnvelope<ComputeSession>>("/compute/sessions", {
      task_spec: body.taskSpec,
      sku_id: body.skuId,
      max_hours: body.maxHours,
      job_id: body.jobId ?? null,
    }),
  );
}

export async function getComputeSession(sessionId: string): Promise<ComputeSession> {
  return unwrapApi(
    api.get<ApiEnvelope<ComputeSession>>(`/compute/sessions/${sessionId}`),
  );
}
