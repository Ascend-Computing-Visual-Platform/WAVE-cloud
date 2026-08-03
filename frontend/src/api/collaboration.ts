import { api, unwrapApi } from "@/api/client";

/**
 * 团队协作（collaboration）接口。
 * 注意：路径参数 team_id 为团队数据库 ID（数字），非 slug。
 */

export type AnnotationTaskSummary = {
  id: string;
  dataset_id?: string;
  status?: string;
  assigned_to_user_id?: number | null;
  reviewer_id?: number | null;
  image_count?: number;
  created_at?: string | null;
};

export async function assignAnnotationTasks(
  workspaceSlug: string,
  teamId: number,
  taskIds: string[],
  assignedToUserId: number,
) {
  return unwrapApi(
    api.post(
      `/workspaces/${workspaceSlug}/teams/${teamId}/collaboration/tasks/assign`,
      { task_ids: taskIds, assigned_to_user_id: assignedToUserId },
    ),
  );
}

export async function autoDistributeAnnotationTasks(
  workspaceSlug: string,
  teamId: number,
  datasetId = "",
) {
  return unwrapApi(
    api.post(
      `/workspaces/${workspaceSlug}/teams/${teamId}/collaboration/tasks/auto-distribute`,
      undefined,
      { params: { dataset_id: datasetId } },
    ),
  );
}

export async function getMyAnnotationTasks(
  workspaceSlug: string,
  teamId: number,
  params?: { dataset_id?: string; status?: string },
): Promise<AnnotationTaskSummary[]> {
  return unwrapApi(
    api.get(`/workspaces/${workspaceSlug}/teams/${teamId}/collaboration/tasks/my`, {
      params,
    }),
  );
}

export async function submitTaskForReview(
  workspaceSlug: string,
  teamId: number,
  taskId: string,
  reviewerId: number,
) {
  return unwrapApi(
    api.post(
      `/workspaces/${workspaceSlug}/teams/${teamId}/collaboration/tasks/${taskId}/submit-review`,
      undefined,
      { params: { reviewer_id: reviewerId } },
    ),
  );
}

export type ReviewDecision = "approved" | "rejected" | "changes_requested";

export async function reviewAnnotationTask(
  workspaceSlug: string,
  teamId: number,
  taskId: string,
  decision: ReviewDecision,
  notes = "",
) {
  return unwrapApi(
    api.post(`/workspaces/${workspaceSlug}/teams/${teamId}/collaboration/tasks/${taskId}/review`, {
      decision,
      notes,
    }),
  );
}

export async function getReviewQueue(
  workspaceSlug: string,
  teamId: number,
  datasetId?: string,
): Promise<AnnotationTaskSummary[]> {
  return unwrapApi(
    api.get(`/workspaces/${workspaceSlug}/teams/${teamId}/collaboration/tasks/review-queue`, {
      params: { dataset_id: datasetId },
    }),
  );
}

export type TeamWorkloadRow = {
  user_id: number;
  username?: string;
  assigned?: number;
  completed?: number;
  pending_review?: number;
};

export async function getTeamWorkload(workspaceSlug: string, teamId: number): Promise<TeamWorkloadRow[]> {
  return unwrapApi(api.get(`/workspaces/${workspaceSlug}/teams/${teamId}/collaboration/workload`));
}

export type TeamActivityItem = {
  id?: string;
  kind?: string;
  actor?: string;
  description?: string;
  created_at?: string | null;
};

export async function getTeamActivity(workspaceSlug: string, teamId: number, limit = 20): Promise<TeamActivityItem[]> {
  return unwrapApi(
    api.get(`/workspaces/${workspaceSlug}/teams/${teamId}/collaboration/activity`, {
      params: { limit },
    }),
  );
}

export async function shareTrainingWithTeam(workspaceSlug: string, teamId: number, jobId: string) {
  return unwrapApi(
    api.post(`/workspaces/${workspaceSlug}/teams/${teamId}/collaboration/training/${jobId}/share`),
  );
}

export async function getTeamTrainingJobs(workspaceSlug: string, teamId: number, status?: string) {
  return unwrapApi(
    api.get(`/workspaces/${workspaceSlug}/teams/${teamId}/collaboration/training`, {
      params: { status },
    }),
  );
}

export async function shareDatasetWithTeam(workspaceSlug: string, teamId: number, datasetId: string) {
  return unwrapApi(
    api.post(`/workspaces/${workspaceSlug}/teams/${teamId}/collaboration/datasets/${datasetId}/share`),
  );
}

export async function getTeamDatasets(workspaceSlug: string, teamId: number) {
  return unwrapApi(api.get(`/workspaces/${workspaceSlug}/teams/${teamId}/collaboration/datasets`));
}
