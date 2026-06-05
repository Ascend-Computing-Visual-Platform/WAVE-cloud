import { api, unwrapApi } from "@/api/client";
import type { ApiEnvelope, ProjectVersionItem } from "@/types/api";

export async function listProjectVersions(
  workspaceSlug: string,
  projectSlug: string,
): Promise<ProjectVersionItem[]> {
  return unwrapApi(api.get<ApiEnvelope<ProjectVersionItem[]>>(
    `/workspaces/${workspaceSlug}/projects/${projectSlug}/versions`,
  ));
}

export async function createProjectVersion(
  workspaceSlug: string,
  projectSlug: string,
  body: {
    name: string;
    notes?: string;
    image_ids?: string[];
    train_ratio?: number;
    valid_ratio?: number;
    test_ratio?: number;
    train_frames?: number;
    valid_frames?: number;
    test_frames?: number;
    resize_strategy?: string;
    preprocessing?: Record<string, unknown>[];
    augmentation?: Record<string, unknown>[];
  },
): Promise<ProjectVersionItem> {
  return unwrapApi(api.post<ApiEnvelope<ProjectVersionItem>>(
    `/workspaces/${workspaceSlug}/projects/${projectSlug}/versions`,
    body,
  ));
}

export async function getProjectVersion(
  workspaceSlug: string,
  projectSlug: string,
  versionId: string,
): Promise<ProjectVersionItem> {
  return unwrapApi(api.get<ApiEnvelope<ProjectVersionItem>>(
    `/workspaces/${workspaceSlug}/projects/${projectSlug}/versions/${versionId}`,
  ));
}
