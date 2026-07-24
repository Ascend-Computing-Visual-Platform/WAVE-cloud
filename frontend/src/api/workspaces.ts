import axios from "axios";
import { api, apiErrorMessage, isMockEnabled, unwrapApi } from "@/api/client";
import type { ApiEnvelope } from "@/types/api";
import type { WorkspaceApiKey, WorkspaceSummary } from "@/types/workspace";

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

export type UsageBreakdownItem = {
  label: string;
  usage: string;
  credits: string;
};

export type WorkspaceUsage = {
  workspace_id: string;
  used: number;
  limit: number;
  reset_at: string;
  reset_label: string;
  api_calls: number;
  storage_used_gb: number;
  storage_limit_gb: number;
  deployment_hours: number;
  breakdown?: {
    inference: UsageBreakdownItem;
    training: UsageBreakdownItem;
    deployment: UsageBreakdownItem;
    storage: UsageBreakdownItem;
  };
};

export type WorkspaceMember = {
  id: string;
  workspace_id: string;
  user_id: number;
  username: string;
  display_name: string;
  email?: string | null;
  avatar_url?: string | null;
  role: string;
};

export type WorkspaceMembersPayload = {
  members: WorkspaceMember[];
  member_count: number;
  seat_limit: number;
  seats_available: number;
};

export type WorkspaceInviteLink = {
  token: string;
  role: string;
  expires_at?: string | null;
};

export type WorkspaceDetail = WorkspaceSummary & {
  my_role?: string;
  description?: string | null;
};

function mockWorkspaces(): Promise<WorkspaceSummary[]> {
  return Promise.resolve([
    {
      id: "ws-mock-1",
      name: "演示工作区",
      slug: "demo",
      plan: "Public Plan",
      member_count: 1,
    },
  ]);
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
      api_calls: 0,
      storage_used_gb: 0,
      storage_limit_gb: 50,
      deployment_hours: 0,
      breakdown: {
        inference: { label: "推理", usage: "0 calls", credits: "0" },
        training: { label: "训练", usage: "0 jobs", credits: "0" },
        deployment: { label: "部署", usage: "0 hours", credits: "0" },
        storage: { label: "存储", usage: "0 GB", credits: "0" },
      },
    };
  }
  return unwrapApi(
    api.get<ApiEnvelope<WorkspaceUsage>>(`/workspaces/${workspaceId}/usage`),
  );
}

function asString(value: unknown, fallback = ""): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return fallback;
}

function normalizeMemberRow(row: Record<string, unknown>): WorkspaceMember {
  const user = row.user as Record<string, unknown> | undefined;
  if (user) {
    return {
      id: asString(row.id, asString(user.id)),
      workspace_id: asString(row.workspace_id),
      user_id: Number(user.id ?? 0),
      username: asString(user.username),
      display_name: asString(user.display_name, asString(user.username)),
      email: (user.email as string | null) ?? null,
      avatar_url: (user.avatar_url as string | null) ?? null,
      role: asString(row.role, "member"),
    };
  }
  return row as unknown as WorkspaceMember;
}

export async function getWorkspace(slug: string): Promise<WorkspaceDetail> {
  if (isMockEnabled()) {
    const list = await mockWorkspaces();
    return { ...(list[0] ?? { id: "1", name: "演示", slug: "demo", plan: "Free", member_count: 1 }), my_role: "owner" };
  }
  const row = await unwrapApi(
    api.get<ApiEnvelope<WorkspaceApiRow & { my_role?: string }>>(`/workspaces/${slug}`),
  );
  return { ...mapWorkspaceSummary(row), my_role: row.my_role };
}

export async function fetchWorkspaceMembers(
  workspaceId: string,
): Promise<WorkspaceMembersPayload> {
  if (isMockEnabled()) {
    const email = localStorage.getItem("user_email") ?? "demo@example.com";
    return {
      members: [
        {
          id: "m-mock",
          workspace_id: workspaceId,
          user_id: 1,
          username: "demo",
          display_name: "演示用户",
          email,
          role: "owner",
        },
      ],
      member_count: 1,
      seat_limit: 3,
      seats_available: 2,
    };
  }
  const data = await unwrapApi(
    api.get<ApiEnvelope<WorkspaceMembersPayload | WorkspaceMember[]>>(
      `/workspaces/${workspaceId}/members`,
    ),
  );
  if (Array.isArray(data)) {
    const members = data.map((m) => normalizeMemberRow(m as unknown as Record<string, unknown>));
    return {
      members,
      member_count: members.length,
      seat_limit: 3,
      seats_available: Math.max(0, 3 - members.length),
    };
  }
  return {
    ...data,
    members: data.members.map((m) =>
      normalizeMemberRow(m as unknown as Record<string, unknown>),
    ),
  };
}

/** @deprecated Use fetchWorkspaceMembers */
export async function listWorkspaceMembers(
  workspaceId: string,
): Promise<WorkspaceMember[]> {
  const payload = await fetchWorkspaceMembers(workspaceId);
  return payload.members;
}

export async function inviteWorkspaceMembers(
  workspaceId: string,
  opts: { emails?: string; username?: string; role?: string },
): Promise<WorkspaceMember[]> {
  if (isMockEnabled()) {
    return listWorkspaceMembers(workspaceId);
  }
  return unwrapApi(
    api.post<ApiEnvelope<WorkspaceMember[]>>(`/workspaces/${workspaceId}/members`, {
      emails: opts.emails,
      username: opts.username,
      role: opts.role ?? "admin",
    }),
  );
}

export async function getWorkspaceInviteLink(
  workspaceId: string,
): Promise<WorkspaceInviteLink | null> {
  if (isMockEnabled()) {
    return { token: "mock-invite-token", role: "admin" };
  }
  return unwrapApi(
    api.get<ApiEnvelope<WorkspaceInviteLink | null>>(`/workspaces/${workspaceId}/invites`),
  );
}

export async function createWorkspaceInviteLink(
  workspaceId: string,
  role: string,
): Promise<WorkspaceInviteLink> {
  if (isMockEnabled()) {
    return { token: `mock-${Date.now()}`, role };
  }
  return unwrapApi(
    api.post<ApiEnvelope<WorkspaceInviteLink>>(`/workspaces/${workspaceId}/invites`, {
      role,
    }),
  );
}

export type WorkspaceTierConfig = {
  workspace_id: number;
  copilot_llm_provider: "external" | "local" | "none";
  audit_log_enabled: boolean;
  audit_log_retention_days: number;
  audit_log_immutable: boolean;
  obs_sts_enabled: boolean;
  obs_sts_token_ttl_seconds: number;
  byok_kms_key_id: string | null;
  dedicated_queue_enabled: boolean;
};

export type WorkspaceTierSummary = {
  workspace_id: number;
  plan_tier: "standard" | "business";
  config: WorkspaceTierConfig;
  upgrade_url: string;
};

export async function getWorkspaceTier(slug: string): Promise<WorkspaceTierSummary> {
  if (isMockEnabled()) {
    return {
      workspace_id: 1,
      plan_tier: "standard",
      config: {
        workspace_id: 1,
        copilot_llm_provider: "external",
        audit_log_enabled: false,
        audit_log_retention_days: 90,
        audit_log_immutable: true,
        obs_sts_enabled: false,
        obs_sts_token_ttl_seconds: 900,
        byok_kms_key_id: null,
        dedicated_queue_enabled: false,
      },
      upgrade_url: "/workspace-settings/plan?upgrade=business",
    };
  }
  return unwrapApi(
    api.get<ApiEnvelope<WorkspaceTierSummary>>(`/workspaces/${slug}/tier`),
  );
}

export async function patchWorkspaceTier(
  slug: string,
  plan_tier: "standard" | "business",
): Promise<WorkspaceTierSummary> {
  return unwrapApi(
    api.patch<ApiEnvelope<WorkspaceTierSummary>>(`/workspaces/${slug}/tier`, {
      plan_tier,
    }),
  );
}

export type WorkspaceTierConfigUpdate = {
  copilot_llm_provider?: "external" | "local" | "none";
  audit_log_enabled?: boolean;
  audit_log_retention_days?: number;
  audit_log_immutable?: boolean;
  obs_sts_enabled?: boolean;
  obs_sts_token_ttl_seconds?: number;
  byok_kms_key_id?: string;
  dedicated_queue_enabled?: boolean;
};

export async function patchWorkspaceTierConfig(
  slug: string,
  config: WorkspaceTierConfigUpdate,
): Promise<WorkspaceTierSummary> {
  return unwrapApi(
    api.patch<ApiEnvelope<WorkspaceTierSummary>>(`/workspaces/${slug}/tier/config`, config),
  );
}

export function workspaceInviteUrl(token: string): string {
  return `${window.location.origin}/join/${token}`;
}

export async function updateWorkspaceMemberRole(
  workspaceId: string,
  userId: number,
  role: string,
): Promise<WorkspaceMember> {
  return unwrapApi(
    api.patch<ApiEnvelope<WorkspaceMember>>(
      `/workspaces/${workspaceId}/members/${userId}`,
      { role },
    ),
  );
}

export async function removeWorkspaceMember(
  workspaceId: string,
  userId: number,
): Promise<void> {
  await unwrapApi(
    api.delete<ApiEnvelope<{ removed: boolean }>>(
      `/workspaces/${workspaceId}/members/${userId}`,
    ),
  );
}

export type TrashItemChild = {
  id: string;
  slug: string;
  name: string;
};

export type TrashItem = {
  type: "project" | "workflow" | "folder";
  id: string;
  slug?: string;
  url_slug?: string;
  name: string;
  full_path?: string;
  children?: TrashItemChild[];
  deleted_at: string | null;
  deleted_by_email?: string | null;
  days_remaining?: number | null;
};

export type TrashPayload = {
  items: TrashItem[];
  count: number;
};

export async function listWorkspaceTrash(slug: string): Promise<TrashPayload> {
  return unwrapApi(api.get<ApiEnvelope<TrashPayload>>(`/workspaces/${slug}/trash`));
}

export async function restoreTrashItem(
  slug: string,
  itemType: string,
  itemId: string,
): Promise<void> {
  await unwrapApi(
    api.post<ApiEnvelope<{ restored: boolean }>>(
      `/workspaces/${slug}/trash/${itemType}/${itemId}/restore`,
    ),
  );
}

export async function purgeTrashItem(
  slug: string,
  itemType: string,
  itemId: string,
): Promise<void> {
  try {
    await unwrapApi(
      api.delete<ApiEnvelope<{ purged: boolean }>>(
        `/workspaces/${slug}/trash/${itemType}/${itemId}`,
      ),
    );
  } catch (e: unknown) {
    throw new Error(apiErrorMessage(e, "永久删除失败"), { cause: e });
  }
}

export async function updateWorkspace(
  slug: string,
  payload: { display_name?: string; description?: string },
): Promise<WorkspaceDetail> {
  const row = await unwrapApi(
    api.put<ApiEnvelope<WorkspaceApiRow & { my_role?: string }>>(`/workspaces/${slug}`, payload),
  );
  return {
    id: String(row.id),
    name: row.display_name ?? row.name ?? row.slug,
    slug: row.slug,
    plan: row.plan ?? "Free",
    member_count: row.member_count ?? 0,
    my_role: row.my_role,
  };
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

export async function deleteWorkspace(slug: string, confirmName: string): Promise<void> {
  if (isMockEnabled()) {
    if (!confirmName.trim()) throw new Error("工作区名称不匹配，请重新输入");
    return;
  }
  try {
    await unwrapApi(
      api.delete<ApiEnvelope<{ deleted: boolean; slug: string }>>(`/workspaces/${slug}`, {
        data: { confirm_name: confirmName },
      }),
    );
  } catch (e: unknown) {
    throw new Error(apiErrorMessage(e, "删除工作区失败"), { cause: e });
  }
}

// ── Workspace API Keys ──

function mockApiKeys(): WorkspaceApiKey[] {
  return [
    { id: "k1", name: "Unnamed Key", prefix: "e5kG", access: "full", created_by_name: "Loner459", created_at: "2026-05-15T00:00:00Z" },
    { id: "k2", name: "Unnamed Key", prefix: "zIfU", access: "full", created_by_name: "Loner459", created_at: "2026-05-20T00:00:00Z" },
    { id: "k3", name: "Unnamed Key", prefix: "5wpH", access: "full", created_by_name: "Loner459", created_at: "2026-05-22T00:00:00Z" },
    { id: "k4", name: "Unnamed Key", prefix: "FCOk", access: "full", created_by_name: "Loner459", created_at: "2026-05-24T00:00:00Z" },
    { id: "k5", name: "Unnamed Key", prefix: "0RxC", access: "full", created_by_name: "Loner459", created_at: "2026-05-25T00:00:00Z" },
    { id: "k6", name: "Unnamed Key", prefix: "iHNK", access: "full", created_by_name: "Loner459", created_at: "2026-05-25T00:00:00Z" },
  ];
}

export async function listWorkspaceApiKeys(workspaceId: string): Promise<WorkspaceApiKey[]> {
  if (isMockEnabled()) return mockApiKeys();
  try {
    const data = await unwrapApi(
      api.get<ApiEnvelope<{ keys: WorkspaceApiKey[] }>>(`/workspaces/${workspaceId}/api-keys`),
    );
    return data.keys ?? [];
  } catch (e: unknown) {
    // 404 or endpoint not yet implemented → return empty
    if (axios.isAxiosError(e) && e.response?.status === 404) return [];
    throw e;
  }
}

export async function createWorkspaceApiKey(
  workspaceId: string,
  payload: { name?: string; scope?: string },
): Promise<WorkspaceApiKey> {
  if (isMockEnabled()) {
    const prefix = Math.random().toString(36).slice(2, 6);
    return {
      id: `k-${Date.now()}`,
      name: payload.name ?? "Unnamed Key",
      prefix,
      full_key: `${prefix}${"x".repeat(28)}`,
      access: "full",
      created_by_name: "Loner459",
      created_at: new Date().toISOString(),
    };
  }
  return unwrapApi(
    api.post<ApiEnvelope<WorkspaceApiKey>>(`/workspaces/${workspaceId}/api-keys`, payload),
  );
}

export async function deleteWorkspaceApiKey(
  workspaceId: string,
  keyId: string,
): Promise<void> {
  if (isMockEnabled()) return;
  await unwrapApi(
    api.delete<ApiEnvelope<{ deleted: boolean }>>(`/workspaces/${workspaceId}/api-keys/${keyId}`),
  );
}

export async function regenerateWorkspaceApiKey(
  workspaceId: string,
  keyId: string,
): Promise<WorkspaceApiKey> {
  if (isMockEnabled()) {
    const prefix = Math.random().toString(36).slice(2, 6);
    return {
      id: keyId,
      name: "Unnamed Key",
      prefix,
      full_key: `${prefix}${"x".repeat(28)}`,
      access: "full",
      created_by_name: "Loner459",
      created_at: new Date().toISOString(),
    };
  }
  return unwrapApi(
    api.post<ApiEnvelope<WorkspaceApiKey>>(`/workspaces/${workspaceId}/api-keys/${keyId}/regenerate`),
  );
}

export async function renameWorkspaceApiKey(
  workspaceId: string,
  keyId: string,
  name: string,
): Promise<WorkspaceApiKey> {
  if (isMockEnabled()) {
    return {
      id: keyId,
      name,
      prefix: "xxxx",
      access: "full",
      created_at: new Date().toISOString(),
    };
  }
  return unwrapApi(
    api.patch<ApiEnvelope<WorkspaceApiKey>>(`/workspaces/${workspaceId}/api-keys/${keyId}`, { name }),
  );
}

// ── Workspace Data Sources ──

export type WorkspaceDataSource = {
  id: string;
  name: string;
  provider: string;
  status: "connected" | "error" | "pending";
  last_sync_at: string | null;
  dataset_count: number;
};

function mockDataSources(): WorkspaceDataSource[] {
  return [
    { id: "ds1", name: "Production S3 Bucket", provider: "AWS S3", status: "connected", last_sync_at: "2026-07-11T08:30:00Z", dataset_count: 3 },
    { id: "ds2", name: "Label Studio Export", provider: "Label Studio", status: "connected", last_sync_at: "2026-07-10T22:15:00Z", dataset_count: 1 },
    { id: "ds3", name: "GCS Backup", provider: "Google Cloud Storage", status: "error", last_sync_at: "2026-07-09T14:00:00Z", dataset_count: 2 },
    { id: "ds4", name: "Azure Blob Archive", provider: "Azure Blob Storage", status: "pending", last_sync_at: null, dataset_count: 0 },
  ];
}

export async function listWorkspaceDataSources(workspaceId: string): Promise<WorkspaceDataSource[]> {
  if (isMockEnabled()) return mockDataSources();
  try {
    const data = await unwrapApi(
      api.get<ApiEnvelope<{ sources: WorkspaceDataSource[] }>>(`/workspaces/${workspaceId}/data-sources`),
    );
    return data.sources ?? [];
  } catch (e: unknown) {
    if (axios.isAxiosError(e) && e.response?.status === 404) return [];
    throw e;
  }
}

export async function syncWorkspaceDataSource(
  workspaceId: string,
  sourceId: string,
): Promise<WorkspaceDataSource> {
  if (isMockEnabled()) {
    const src = mockDataSources().find((s) => s.id === sourceId);
    if (src) return { ...src, status: "connected", last_sync_at: new Date().toISOString() };
    // fallback: return a new connected source
    return { id: sourceId, name: "Unknown", provider: "Unknown", status: "connected", last_sync_at: new Date().toISOString(), dataset_count: 0 };
  }
  return unwrapApi(
    api.post<ApiEnvelope<WorkspaceDataSource>>(`/workspaces/${workspaceId}/data-sources/${sourceId}/sync`),
  );
}

export async function deleteWorkspaceDataSource(
  workspaceId: string,
  sourceId: string,
): Promise<void> {
  if (isMockEnabled()) return;
  await unwrapApi(
    api.delete<ApiEnvelope<{ deleted: boolean }>>(`/workspaces/${workspaceId}/data-sources/${sourceId}`),
  );
}

// ── Audit Logs ──

export type AuditLogEntry = {
  id: string;
  action: string;
  actor: string;
  target: string;
  timestamp: string | null;
  category: "project" | "workspace" | "api" | "member";
};

export async function getWorkspaceAuditLogs(workspaceId: string): Promise<AuditLogEntry[]> {
  if (isMockEnabled()) {
    return [];
  }
  try {
    return await unwrapApi(
      api.get<ApiEnvelope<AuditLogEntry[]>>(`/workspaces/${workspaceId}/audit-logs`),
    );
  } catch (e: unknown) {
    if (axios.isAxiosError(e) && e.response?.status === 404) return [];
    throw e;
  }
}
