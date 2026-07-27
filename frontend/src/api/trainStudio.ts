import { api, unwrapApi } from "@/api/client";
import type { ApiEnvelope, JobItem } from "@/types/api";
import type {
  AutoDLWalletBalance,
  HuaweiWalletBalance,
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

export async function getHuaweiWalletBalance(): Promise<HuaweiWalletBalance> {
  return unwrapApi(
    api.get<ApiEnvelope<HuaweiWalletBalance>>("/compute/huawei/wallet"),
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

export async function getComputeArtifactDownloadUrl(
  sessionId: string,
  artifactUri: string,
): Promise<{ url: string; expires_at: string }> {
  return unwrapApi(
    api.post<ApiEnvelope<{ url: string; expires_at: string }>>(
      `/compute/sessions/${sessionId}/artifacts/download`,
      { artifact_uri: artifactUri },
    ),
  );
}

/** Phase 3: 轮询云 Provider 真实作业状态。
 *
 * 仅 cloud 模式任务可用；返回同步后的 job 与 remote status。
 * 前端应在云作业提交后周期性调用此端点（如每 10s），直到状态变为终态。
 */
export async function refreshJobStatus(jobId: string): Promise<{
  job: JobItem;
  synced: boolean;
  remote_status: string;
  provider: string;
  mode: string;
  warnings: string[];
  errors: string[];
}> {
  return unwrapApi(
    api.post<ApiEnvelope<{
      job: JobItem;
      synced: boolean;
      remote_status: string;
      provider: string;
      mode: string;
      warnings: string[];
      errors: string[];
    }>>(`/jobs/${jobId}/refresh`),
  );
}

export async function powerOffComputeSession(sessionId: string): Promise<ComputeSession> {
  return unwrapApi(
    api.post<ApiEnvelope<ComputeSession>>(
      `/compute/sessions/${sessionId}/power-off`,
    ),
  );
}

export async function releaseComputeSession(sessionId: string): Promise<ComputeSession> {
  return unwrapApi(
    api.post<ApiEnvelope<ComputeSession>>(
      `/compute/sessions/${sessionId}/release`,
    ),
  );
}
