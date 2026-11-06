import { api, isMockEnabled, unwrapApi } from "@/api/client";
import { mockJobs, mockMigrate } from "@/mocks/mockApi";
import type { ApiEnvelope, JobItem } from "@/types/api";

export async function listJobs(params?: {
  project_id?: number;
  version_id?: string;
}): Promise<JobItem[]> {
  if (isMockEnabled()) {
    const res = await mockJobs();
    if (!res.ok) throw new Error(res.error);
    return res.data;
  }
  return unwrapApi(api.get<ApiEnvelope<JobItem[]>>("/jobs", { params }));
}

export async function getJob(jobId: string): Promise<JobItem> {
  if (isMockEnabled()) {
    const res = await mockJobs();
    if (!res.ok) throw new Error(res.error);
    const found = res.data.find((j) => j.id === jobId);
    if (!found) throw new Error("任务不存在");
    return found;
  }
  return unwrapApi(api.get<ApiEnvelope<JobItem>>(`/jobs/${jobId}`));
}

export type TrainingAgentStatus = {
  provider: "local_gpu_agent";
  configured: boolean;
  online: boolean;
  runner_id: string | null;
  last_seen: string | null;
  age_seconds: number | null;
  capabilities: {
    ready: boolean;
    platform: string;
    python_version: string;
    python_executable: string;
    training_python_ready: boolean;
    gpu_available: boolean;
    gpu_name: string | null;
    gpu_memory_mb: number | null;
    driver_version: string | null;
    cuda_available: boolean;
    cuda_version: string | null;
    packages: Record<string, boolean>;
    issues: string[];
  } | null;
};

export async function getTrainingAgentStatus(): Promise<TrainingAgentStatus> {
  return unwrapApi(
    api.get<ApiEnvelope<TrainingAgentStatus>>("/jobs/agent/status"),
  );
}

export type TrainingArtifact = {
  name: string;
  kind: string;
  storage_key?: string;
  size_bytes?: number;
};

export type TrainingJobResult = {
  job: JobItem;
  status: JobItem["status"];
  test_results: Record<string, unknown>;
  artifacts: TrainingArtifact[];
  output_model: {
    id: string;
    filename: string;
    size_bytes: number;
    wave_project_id?: number | null;
    created_at?: string | null;
  } | null;
  deployment_ready: boolean;
  deployment_blocker?: string | null;
};

export async function getJobResult(jobId: string): Promise<TrainingJobResult> {
  return unwrapApi(
    api.get<ApiEnvelope<TrainingJobResult>>(`/jobs/${jobId}/result`),
  );
}

export async function createJob(body: {
  name: string;
  experiment_id?: string | null;
  git_commit?: string;
  status?: JobItem["status"];
  mode?: JobItem["mode"];
  hyperparams?: Record<string, unknown>;
}): Promise<JobItem> {
  if (isMockEnabled()) {
    const res = await mockJobs();
    if (!res.ok) throw new Error(res.error);
    return {
      ...res.data[0],
      id: `job-${Date.now()}`,
      name: body.name,
      status: body.status ?? "queued",
      mode: body.mode ?? "local",
      git_commit: body.git_commit,
      updated_at: new Date().toISOString(),
    };
  }
  return unwrapApi(api.post<ApiEnvelope<JobItem>>("/jobs", body));
}

export type ExperimentComparison = {
  experiment_id: string | null;
  project_id: number | null;
  storage: string;
  runs: Array<{
    release_id: string;
    count: number;
    succeeded: number;
    failed: number;
    success_rate: number;
    queue_duration_ms: { average: number | null; p50: number | null; p95: number | null };
    training_duration_ms: { average: number | null; p50: number | null; p95: number | null };
    total_duration_ms: { average: number | null; p50: number | null; p95: number | null };
    metrics_average: Record<string, number>;
  }>;
  jobs: Array<Record<string, unknown>>;
};

export async function compareExperiment(
  experimentId: string,
  projectId?: number,
): Promise<ExperimentComparison> {
  return unwrapApi(
    api.get<ApiEnvelope<ExperimentComparison>>(`/jobs/experiments/${encodeURIComponent(experimentId)}/compare`, {
      params: projectId === undefined ? undefined : { project_id: projectId },
    }),
  );
}

export async function exportExperiment(
  experimentId: string,
  format: "json" | "csv" = "json",
  projectId?: number,
) {
  return api.get(`/jobs/experiments/${encodeURIComponent(experimentId)}/export`, {
    params: { format, ...(projectId === undefined ? {} : { project_id: projectId }) },
    responseType: format === "csv" ? "blob" : "json",
  });
}

export async function patchJob(
  jobId: string,
  body: { status?: JobItem["status"]; git_commit?: string; obs_checkpoint_key?: string },
): Promise<JobItem> {
  if (isMockEnabled()) {
    const res = await mockJobs();
    if (!res.ok) throw new Error(res.error);
    return { ...res.data[0]!, id: jobId, ...body, updated_at: new Date().toISOString() };
  }
  return unwrapApi(api.patch<ApiEnvelope<JobItem>>(`/jobs/${jobId}`, body));
}

/** 控制面：标记本地任务 running（不启动真实训练进程） */
export async function startLocalJob(jobId: string): Promise<JobItem> {
  if (isMockEnabled()) {
    return patchJob(jobId, { status: "running" });
  }
  return unwrapApi(api.post<ApiEnvelope<JobItem>>(`/jobs/${jobId}/start`, {}));
}

export async function migrateJob(jobId: string): Promise<void> {
  if (isMockEnabled()) {
    const res = await mockMigrate(jobId);
    if (!res.ok) throw new Error(res.error);
    return;
  }
  await unwrapApi(api.post<ApiEnvelope<{ accepted: true }>>(`/jobs/${jobId}/migrate`, {}));
}

// ---------------------------------------------------------------------------
// 任务控制面 / Agent 内部接口（接口层对齐）
// ---------------------------------------------------------------------------

export type JobControlAction = "pause" | "resume" | "retry" | "cancel";

export async function controlJob(
  jobId: string,
  action: JobControlAction,
): Promise<{ job: JobItem; action: JobControlAction; previous_status: string; control_plane_only: boolean }> {
  return unwrapApi(api.post(`/jobs/${jobId}/control`, { action }));
}

export async function stopCloudJob(jobId: string) {
  return unwrapApi(api.post(`/jobs/${jobId}/stop`));
}

export async function readRecentJobLogs(jobId: string, limit = 50) {
  return unwrapApi(api.get(`/jobs/${jobId}/logs`, { params: { limit } }));
}

export async function listJobCheckpoints(jobId: string) {
  return unwrapApi(api.get(`/jobs/${jobId}/checkpoints`));
}

// ---- Agent 内部接口（JOB_AGENT_SECRET 认证，本地执行器调用） ----

export async function agentClaimJob(body: {
  mode?: string;
  runner_id?: string | null;
  provider?: string | null;
}) {
  return unwrapApi(api.post("/jobs/agent/claim", body));
}

export async function agentHeartbeat(body: {
  runner_id?: string | null;
  provider?: string | null;
}) {
  return unwrapApi(api.post("/jobs/agent/heartbeat", body));
}

export async function agentDownloadDataset(jobId: string): Promise<Blob> {
  const res = await api.get<Blob>(`/jobs/${jobId}/agent/dataset`, {
    responseType: "blob",
  });
  return res.data;
}

export async function agentSyncOutput(jobId: string, finalMetrics?: Record<string, unknown>) {
  return unwrapApi(api.post(`/jobs/${jobId}/agent/sync-output`, { final_metrics: finalMetrics ?? null }));
}

export async function agentFinishJob(jobId: string, body: {
  status: "succeeded" | "failed";
  runner_id?: string | null;
  message?: string | null;
  error?: string | null;
  metrics?: Record<string, unknown> | null;
  obs_checkpoint_key?: string | null;
}) {
  return unwrapApi(api.post(`/jobs/${jobId}/finish`, body));
}

export async function agentIngestMetrics(jobId: string, metrics: Record<string, unknown>) {
  return unwrapApi(api.post(`/jobs/${jobId}/metrics`, metrics));
}

export async function agentIngestLogs(jobId: string, lines: string[], singleLine?: string) {
  return unwrapApi(api.post(`/jobs/${jobId}/logs`, { line: singleLine ?? null, lines }));
}
