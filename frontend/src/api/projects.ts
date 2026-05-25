import { api, isMockEnabled, unwrapApi } from "@/api/client";
import { listWorkspaces } from "@/api/workspaces";
import type { ApiEnvelope } from "@/types/api";
import type { ProjectSummary } from "@/types/workspace";

type ProjectApiRow = {
  id: number | string;
  slug: string;
  name: string;
  project_type?: string;
  updated_at?: string;
};

function mapProject(row: ProjectApiRow, workspaceId: string): ProjectSummary {
  return {
    id: String(row.id),
    slug: row.slug,
    workspace_id: workspaceId,
    name: row.name,
    type: row.project_type ?? "general",
    updated_at: row.updated_at ?? new Date().toISOString(),
  };
}

/** 将 query 中的 workspace id 或 slug 解析为 API 路径用的 slug */
async function resolveWorkspaceSlug(workspaceIdOrSlug?: string): Promise<string> {
  const workspaces = await listWorkspaces();
  if (!workspaces.length) {
    throw new Error("请先创建工作区");
  }
  if (!workspaceIdOrSlug) {
    return workspaces[0].slug;
  }
  const bySlug = workspaces.find((w) => w.slug === workspaceIdOrSlug);
  if (bySlug) return bySlug.slug;
  const byId = workspaces.find((w) => w.id === workspaceIdOrSlug);
  if (byId) return byId.slug;
  return workspaceIdOrSlug;
}

export async function listProjects(workspaceIdOrSlug?: string): Promise<ProjectSummary[]> {
  if (isMockEnabled()) {
    return [
      {
        id: "proj-1",
        slug: "sample-detection",
        workspace_id: "ws-mock-1",
        name: "示例检测项目",
        type: "object-detection",
        updated_at: new Date().toISOString(),
      },
    ];
  }
  const slug = await resolveWorkspaceSlug(workspaceIdOrSlug);
  const ws = (await listWorkspaces()).find((w) => w.slug === slug);
  const rows = await unwrapApi(
    api.get<ApiEnvelope<ProjectApiRow[]>>(`/workspaces/${slug}/projects`),
  );
  const workspaceId = ws?.id ?? workspaceIdOrSlug ?? slug;
  return rows.map((r) => mapProject(r, workspaceId));
}

export async function createProject(
  name: string,
  workspaceIdOrSlug?: string,
  projectType = "general",
  visibility: "public" | "private" = "private",
): Promise<ProjectSummary> {
  if (isMockEnabled()) {
    return {
      id: `proj-${Date.now()}`,
      slug: name.toLowerCase().replace(/\s+/g, "-"),
      workspace_id: workspaceIdOrSlug ?? "ws-mock-1",
      name,
      type: projectType,
      updated_at: new Date().toISOString(),
    };
  }
  const slug = await resolveWorkspaceSlug(workspaceIdOrSlug);
  const ws = (await listWorkspaces()).find((w) => w.slug === slug);
  const row = await unwrapApi(
    api.post<ApiEnvelope<ProjectApiRow>>(`/workspaces/${slug}/projects`, {
      name,
      project_type: projectType,
      visibility,
    }),
  );
  return mapProject(row, ws?.id ?? slug);
}
