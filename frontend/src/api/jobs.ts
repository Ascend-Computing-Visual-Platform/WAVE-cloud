import { api, isMockEnabled, unwrapApi } from "@/api/client";
import { mockJobs, mockMigrate } from "@/mocks/mockApi";
import type { ApiEnvelope, JobItem } from "@/types/api";

export async function listJobs(): Promise<JobItem[]> {
  if (isMockEnabled()) {
    const res = await mockJobs();
    if (!res.ok) throw new Error(res.error);
    return res.data;
  }
  return unwrapApi(api.get<ApiEnvelope<JobItem[]>>("/jobs"));
}

export async function createJob(body: {
  name: string;
  git_commit?: string;
  status?: JobItem["status"];
  mode?: JobItem["mode"];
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

export async function migrateJob(jobId: string): Promise<void> {
  if (isMockEnabled()) {
    const res = await mockMigrate(jobId);
    if (!res.ok) throw new Error(res.error);
    return;
  }
  await unwrapApi(api.post<ApiEnvelope<{ accepted: true }>>(`/jobs/${jobId}/migrate`, {}));
}
