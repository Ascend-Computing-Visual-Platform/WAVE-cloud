import { api, unwrapApi } from "@/api/client";
import type { ProjectFolderItem, ProjectItem } from "@/types/workspace";

export async function listProjects(workspaceSlug: string): Promise<ProjectItem[]> {
  return unwrapApi(api.get(`/workspaces/${workspaceSlug}/projects`));
}

export async function createProject(
  workspaceSlug: string,
  name: string,
  opts?: { project_type?: string; visibility?: string; folder_id?: number | null },
): Promise<ProjectItem> {
  return unwrapApi(api.post(`/workspaces/${workspaceSlug}/projects`, { name, ...opts }));
}

export async function listFolders(workspaceSlug: string): Promise<ProjectFolderItem[]> {
  return unwrapApi(api.get(`/workspaces/${workspaceSlug}/projects/folders`));
}

export async function listCollaborators(workspaceSlug: string, projectSlug: string) {
  return unwrapApi(api.get(`/workspaces/${workspaceSlug}/projects/${projectSlug}/collaborators`));
}

export async function setCollaborator(
  workspaceSlug: string,
  projectSlug: string,
  userId: number,
  permission: string,
) {
  return unwrapApi(
    api.put(`/workspaces/${workspaceSlug}/projects/${projectSlug}/collaborators/${userId}`, {
      permission,
    }),
  );
}

export async function archiveProject(workspaceSlug: string, projectSlug: string) {
  return unwrapApi(api.post(`/workspaces/${workspaceSlug}/projects/${projectSlug}/archive`));
}
