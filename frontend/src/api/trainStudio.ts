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
  DatasetStructureCheck,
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

export async function validateTrainingDataset(
  taskSpec: TaskSpecPayload,
): Promise<DatasetStructureCheck> {
  return unwrapApi(
    api.post<ApiEnvelope<DatasetStructureCheck>>("/task-specs/validate-dataset", {
      task_type: taskSpec.task_type,
      format: taskSpec.dataset.format,
      local_path: taskSpec.dataset.local_path,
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

export type HuaweiCredentialConfiguration = {
  configured: boolean;
  source: "user" | "env" | "ecs_metadata" | "none";
  access_key_hint: string | null;
  updated_at: string | null;
  encryption_ready: boolean;
};

export async function getHuaweiCredentialConfiguration(): Promise<HuaweiCredentialConfiguration> {
  return unwrapApi(
    api.get<ApiEnvelope<HuaweiCredentialConfiguration>>("/storage/huawei"),
  );
}

export async function saveHuaweiCredentialConfiguration(payload: {
  access_key: string;
  secret_key: string;
}): Promise<HuaweiCredentialConfiguration> {
  return unwrapApi(
    api.put<ApiEnvelope<HuaweiCredentialConfiguration>>("/storage/huawei", payload),
  );
}

export async function deleteHuaweiCredentialConfiguration(): Promise<void> {
  await api.delete("/storage/huawei");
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

export async function listComputeSessions(params?: {
  jobId?: string;
  projectId?: number;
  status?: string;
  limit?: number;
}): Promise<ComputeSession[]> {
  return unwrapApi(
    api.get<ApiEnvelope<ComputeSession[]>>("/compute/sessions", {
      params: {
        job_id: params?.jobId,
        project_id: params?.projectId,
        status: params?.status,
        limit: params?.limit,
      },
    }),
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

export type ComputeArtifactVerifyResult = {
  artifact_uri: string;
  status: "verified" | "mismatch";
  expected_sha256: string;
  computed_sha256: string;
  size_bytes: number;
  verified_at: string;
};

export async function verifyComputeArtifact(
  sessionId: string,
  artifactUri: string,
): Promise<ComputeArtifactVerifyResult> {
  return unwrapApi(
    api.post<ApiEnvelope<ComputeArtifactVerifyResult>>(
      `/compute/sessions/${sessionId}/artifacts/verify`,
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
  remote_status: string | null;
  provider: string | null;
  mode: string | null;
  warnings: string[];
  errors: string[];
}> {
  return unwrapApi(
    api.post<ApiEnvelope<{
      job: JobItem;
      synced: boolean;
      remote_status: string | null;
      provider: string | null;
      mode: string | null;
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

// ---------------------------------------------------------------------------
// 任务模板详情 / AutoDL 实例 / 账本 / SSH 检查（接口层对齐）
// ---------------------------------------------------------------------------

export async function getTaskTemplate(taskType: string): Promise<TaskTemplate> {
  return unwrapApi(api.get<ApiEnvelope<TaskTemplate>>(`/task-templates/${taskType}`));
}

export type AutoDLInstance = {
  uuid: string;
  name?: string;
  status?: string;
  region?: string;
  gpu_type?: string;
  gpu_count?: number;
  charge_type?: string;
  created_at?: string | null;
};

export async function listAutoDLInstances(params?: {
  page_index?: number;
  page_size?: number;
}): Promise<AutoDLInstance[]> {
  const payload = await unwrapApi(
    api.get<ApiEnvelope<unknown>>("/compute/autodl/instances", { params }),
  );
  if (Array.isArray(payload)) return payload as AutoDLInstance[];

  // Older backends forwarded AutoDL's raw { data: { list: [...] } } envelope.
  if (payload && typeof payload === "object") {
    const data = (payload as { data?: unknown }).data;
    if (data && typeof data === "object") {
      const rows = (data as { list?: unknown }).list;
      if (Array.isArray(rows)) return rows as AutoDLInstance[];
    }
  }
  throw new Error("AutoDL instance list response is invalid");
}

export async function listAutoDLPrivateImages(params?: {
  page_index?: number;
  page_size?: number;
}) {
  return unwrapApi(api.get<ApiEnvelope<unknown>>("/compute/autodl/images/private", { params }));
}

export async function getAutoDLInstanceStatus(instanceUuid: string) {
  return unwrapApi(api.get<ApiEnvelope<unknown>>(`/compute/autodl/instances/${instanceUuid}/status`));
}

export async function getAutoDLInstanceSnapshot(instanceUuid: string) {
  return unwrapApi(api.get<ApiEnvelope<unknown>>(`/compute/autodl/instances/${instanceUuid}/snapshot`));
}

export async function powerOnAutoDLInstance(instanceUuid: string, startCommand?: string) {
  return unwrapApi(
    api.post<ApiEnvelope<unknown>>(`/compute/autodl/instances/${instanceUuid}/power-on`, {
      start_command: startCommand ?? null,
    }),
  );
}

export async function powerOffAutoDLInstance(instanceUuid: string) {
  return unwrapApi(api.post<ApiEnvelope<unknown>>(`/compute/autodl/instances/${instanceUuid}/power-off`));
}

export async function releaseAutoDLInstance(instanceUuid: string) {
  return unwrapApi(api.post<ApiEnvelope<unknown>>(`/compute/autodl/instances/${instanceUuid}/release`));
}

export type SshCheckResult = {
  ssh?: { connected?: boolean; message?: string };
  docker?: { available?: boolean; message?: string };
  host?: string;
};

export async function checkSshConnectivity(): Promise<SshCheckResult> {
  return unwrapApi(api.get<ApiEnvelope<SshCheckResult>>("/compute/ssh/check"));
}

export type BillingLedgerEntry = {
  id: string;
  entry_type?: string;
  amount_cents?: number;
  balance_after_cents?: number;
  frozen_after_cents?: number;
  description?: string;
  created_at?: string | null;
  mock?: boolean;
};

export async function listBillingLedger(limit = 50): Promise<BillingLedgerEntry[]> {
  return unwrapApi(api.get<ApiEnvelope<BillingLedgerEntry[]>>("/compute/account/ledger", { params: { limit } }));
}

/** 幂等 mock 充值（/compute/account/mock-grant），与 dev-grant 不同端点 */
export async function grantMockBalanceIdempotent(
  amountCents: number,
  idempotencyKey: string,
): Promise<{
  ledger_id: string;
  amount_cents: number;
  balance_before_cents: number;
  balance_after_cents: number;
  idempotent_replay: boolean;
  mock: boolean;
  account: BillingAccount;
}> {
  return unwrapApi(
    api.post<ApiEnvelope<{
      ledger_id: string;
      amount_cents: number;
      balance_before_cents: number;
      balance_after_cents: number;
      idempotent_replay: boolean;
      mock: boolean;
      account: BillingAccount;
    }>>("/compute/account/mock-grant", {
      amount_cents: amountCents,
      idempotency_key: idempotencyKey,
    }),
  );
}

export async function stopComputeSession(sessionId: string): Promise<ComputeSession> {
  return unwrapApi(api.post<ApiEnvelope<ComputeSession>>(`/compute/sessions/${sessionId}/stop`));
}
