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
};

export async function getJobResult(jobId: string): Promise<TrainingJobResult> {
  return unwrapApi(
    api.get<ApiEnvelope<TrainingJobResult>>(`/jobs/${jobId}/result`),
  );
}

export async function createJob(body: {
  name: string;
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
