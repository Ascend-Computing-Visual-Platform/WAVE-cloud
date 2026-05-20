import { api, unwrapApi } from "@/api/client";
import type { WorkspaceItem, WorkspaceMemberItem } from "@/types/workspace";

export async function listWorkspaces(): Promise<WorkspaceItem[]> {
  return unwrapApi(api.get("/workspaces"));
}

export async function createWorkspace(display_name: string, slug?: string): Promise<WorkspaceItem> {
  return unwrapApi(api.post("/workspaces", { display_name, slug }));
}

export async function getWorkspace(slug: string): Promise<WorkspaceItem> {
  return unwrapApi(api.get(`/workspaces/${slug}`));
}

export async function listMembers(slug: string): Promise<WorkspaceMemberItem[]> {
  return unwrapApi(api.get(`/workspaces/${slug}/members`));
}

export async function updateMemberRole(slug: string, userId: number, role: string): Promise<void> {
  await unwrapApi(api.put(`/workspaces/${slug}/members/${userId}/role`, { role }));
}

export async function createInvite(slug: string, role = "member"): Promise<{ token: string }> {
  return unwrapApi(api.post(`/workspaces/${slug}/invites`, { role }));
}

export async function joinWorkspace(token: string): Promise<WorkspaceItem> {
  return unwrapApi(api.post(`/workspaces/join/${token}`));
}
