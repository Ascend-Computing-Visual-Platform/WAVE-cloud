import { api, isMockEnabled, unwrapApi } from "@/api/client";
import type { ApiEnvelope } from "@/types/api";
import type { WorkspaceSummary } from "@/types/workspace";

/** Raw workspace row from `/api/workspaces/` (backend uses `display_name`). */
type WorkspaceApiRow = {
  id: number | string;
  slug: string;
  display_name?: string;
  name?: string;
  plan?: string;
  member_count?: number;
};

function mapWorkspaceSummary(row: WorkspaceApiRow): WorkspaceSummary {
  return {
    id: String(row.id),
    name: row.display_name ?? row.name ?? row.slug,
    slug: row.slug,
    plan: row.plan ?? "Free",
    member_count: row.member_count ?? 0,
  };
}

export type WorkspaceUsage = {
  workspace_id: string;
  used: number;
  limit: number;
  reset_at: string;
  reset_label: string;
  breakdown?: { copilot_sessions: number; training_jobs: number };
};

export type WorkspaceMember = {
  id: string;
  workspace_id: string;
  user_id: number;
  username: string;
  display_name: string;
  avatar_url?: string | null;
  role: string;
};

async function mockWorkspaces(): Promise<WorkspaceSummary[]> {
  return [
    {
      id: "ws-mock-1",
      name: "演示工作区",
      slug: "demo",
      plan: "Public Plan",
      member_count: 1,
    },
  ];
}

export async function listWorkspaces(): Promise<WorkspaceSummary[]> {
  if (isMockEnabled()) return mockWorkspaces();
  const rows = await unwrapApi(api.get<ApiEnvelope<WorkspaceApiRow[]>>("/workspaces/"));
  return rows.map(mapWorkspaceSummary);
}

export async function getWorkspaceUsage(workspaceId: string): Promise<WorkspaceUsage> {
  if (isMockEnabled()) {
    return {
      workspace_id: workspaceId,
      used: 0,
      limit: 15,
      reset_at: new Date().toISOString(),
      reset_label: "每月 1 日重置",
    };
  }
  return unwrapApi(
    api.get<ApiEnvelope<WorkspaceUsage>>(`/workspaces/${workspaceId}/usage`),
  );
}

export async function listWorkspaceMembers(
  workspaceId: string,
): Promise<WorkspaceMember[]> {
  if (isMockEnabled()) {
    return [
      {
        id: "m-mock",
        workspace_id: workspaceId,
        user_id: 1,
        username: "demo",
        display_name: "演示用户",
        role: "owner",
      },
    ];
  }
  return unwrapApi(
    api.get<ApiEnvelope<WorkspaceMember[]>>(`/workspaces/${workspaceId}/members`),
  );
}

export async function inviteWorkspaceMember(
  workspaceId: string,
  username: string,
): Promise<WorkspaceMember> {
  return unwrapApi(
    api.post<ApiEnvelope<WorkspaceMember>>(`/workspaces/${workspaceId}/members`, {
      username,
    }),
  );
}

export async function createWorkspace(name: string): Promise<WorkspaceSummary> {
  if (isMockEnabled()) {
    return {
      id: `ws-${Date.now()}`,
      name,
      slug: name.toLowerCase().replace(/\s+/g, "-"),
      plan: "free",
      member_count: 1,
    };
  }
  const row = await unwrapApi(
    api.post<ApiEnvelope<WorkspaceApiRow>>("/workspaces/", { display_name: name }),
  );
  return mapWorkspaceSummary(row);
}
