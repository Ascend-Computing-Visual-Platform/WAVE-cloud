import { api, unwrapApi } from "@/api/client";
import type {
  ApiEnvelope,
  ProjectVersionItem,
  VersionExportResult,
  VersionImagesResult,
} from "@/types/api";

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
    use_all_images?: boolean;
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

export async function renameProjectVersion(
  workspaceSlug: string,
  projectSlug: string,
  versionId: string,
  name: string,
): Promise<ProjectVersionItem> {
  return unwrapApi(api.patch<ApiEnvelope<ProjectVersionItem>>(
    `/workspaces/${workspaceSlug}/projects/${projectSlug}/versions/${versionId}`,
    { name },
  ));
}

export async function deleteProjectVersion(
  workspaceSlug: string,
  projectSlug: string,
  versionId: string,
): Promise<void> {
  return unwrapApi(api.delete<ApiEnvelope<null>>(
    `/workspaces/${workspaceSlug}/projects/${projectSlug}/versions/${versionId}`,
  ));
}

export async function getVersionImages(
  workspaceSlug: string,
  projectSlug: string,
  versionId: string,
  offset = 0,
  limit = 20,
): Promise<VersionImagesResult> {
  return unwrapApi(api.get<ApiEnvelope<VersionImagesResult>>(
    `/workspaces/${workspaceSlug}/projects/${projectSlug}/versions/${versionId}/images`,
    { params: { offset, limit } },
  ));
}

export async function exportVersion(
  workspaceSlug: string,
  projectSlug: string,
  versionId: string,
): Promise<VersionExportResult> {
  return unwrapApi(api.get<ApiEnvelope<VersionExportResult>>(
    `/workspaces/${workspaceSlug}/projects/${projectSlug}/versions/${versionId}/export`,
  ));
}
