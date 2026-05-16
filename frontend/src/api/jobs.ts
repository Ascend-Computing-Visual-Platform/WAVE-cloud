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

export async function migrateJob(jobId: string): Promise<void> {
  if (isMockEnabled()) {
    const res = await mockMigrate(jobId);
    if (!res.ok) throw new Error(res.error);
    return;
  }
  await unwrapApi(api.post<ApiEnvelope<{ accepted: true }>>(`/jobs/${jobId}/migrate`, {}));
}
