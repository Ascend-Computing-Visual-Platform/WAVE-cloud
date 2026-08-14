import { api, unwrapApi } from "@/api/client";
import type { TeamItem, TeamProjectPerm } from "@/types/workspace";

export async function listTeams(workspaceSlug: string): Promise<TeamItem[]> {
  return unwrapApi(api.get(`/workspaces/${workspaceSlug}/teams/`));
}

export async function createTeam(workspaceSlug: string, name: string): Promise<TeamItem> {
  return unwrapApi(api.post(`/workspaces/${workspaceSlug}/teams/`, { name }));
}

export async function getTeam(workspaceSlug: string, teamSlug: string): Promise<TeamItem> {
  return unwrapApi(api.get(`/workspaces/${workspaceSlug}/teams/${teamSlug}`));
}

export type TeamMemberRow = {
  user: { id: number; username: string };
  role: string;
};

export async function listTeamMembers(
  workspaceSlug: string,
  teamSlug: string,
): Promise<TeamMemberRow[]> {
  return unwrapApi(api.get(`/workspaces/${workspaceSlug}/teams/${teamSlug}/members`));
}

export async function addTeamMember(workspaceSlug: string, teamSlug: string, userId: number) {
  return unwrapApi(api.post(`/workspaces/${workspaceSlug}/teams/${teamSlug}/members`, { user_id: userId }));
}

export async function listTeamProjects(workspaceSlug: string, teamSlug: string): Promise<TeamProjectPerm[]> {
  return unwrapApi(api.get(`/workspaces/${workspaceSlug}/teams/${teamSlug}/projects`));
}

export async function setTeamProjectPermission(
  workspaceSlug: string,
  teamSlug: string,
  projectSlug: string,
  permission: string,
) {
  return unwrapApi(
    api.put(`/workspaces/${workspaceSlug}/teams/${teamSlug}/projects/${projectSlug}`, { permission }),
  );
}
