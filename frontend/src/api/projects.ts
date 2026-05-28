import { api, isMockEnabled, unwrapApi } from "@/api/client";
import { listWorkspaces } from "@/api/workspaces";
import type { ApiEnvelope } from "@/types/api";
import type { ProjectSummary } from "@/types/workspace";

type ProjectApiRow = {
  id: number | string;
  slug: string;
  name: string;
  project_type?: string;
  visibility?: string;
  description?: string | null;
  updated_at?: string;
  created_at?: string;
};

const mockProjects = new Map<string, ProjectSummary>();

function normalizeVisibility(value?: string | null): "public" | "private" {
  return value === "public" ? "public" : "private";
}

function mapProject(row: ProjectApiRow, workspaceId: string): ProjectSummary {
  return {
    id: String(row.id),
    slug: row.slug,
    workspace_id: workspaceId,
    name: row.name,
    type: row.project_type ?? "general",
    visibility: normalizeVisibility(row.visibility),
    description: row.description ?? null,
    updated_at: row.updated_at ?? new Date().toISOString(),
    created_at: row.created_at,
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
    if (mockProjects.size === 0) {
      const sample: ProjectSummary = {
        id: "proj-1",
        slug: "sample-detection",
        workspace_id: "ws-mock-1",
        name: "示例检测项目",
        type: "object-detection",
        visibility: "private",
        updated_at: new Date().toISOString(),
      };
      mockProjects.set(sample.slug, sample);
    }
    return [...mockProjects.values()];
  }
  const slug = await resolveWorkspaceSlug(workspaceIdOrSlug);
  const ws = (await listWorkspaces()).find((w) => w.slug === slug);
  const rows = await unwrapApi(
    api.get<ApiEnvelope<ProjectApiRow[]>>(`/workspaces/${slug}/projects`),
  );
  const workspaceId = ws?.id ?? workspaceIdOrSlug ?? slug;
  return rows.map((r) => mapProject(r, workspaceId));
}

export async function getProject(
  projectSlug: string,
  workspaceIdOrSlug?: string,
): Promise<ProjectSummary> {
  if (isMockEnabled()) {
    const list = await listProjects(workspaceIdOrSlug);
    const found = list.find((p) => p.slug === projectSlug);
    if (!found) throw new Error("项目不存在");
    return found;
  }
  const slug = await resolveWorkspaceSlug(workspaceIdOrSlug);
  const ws = (await listWorkspaces()).find((w) => w.slug === slug);
  const row = await unwrapApi(
    api.get<ApiEnvelope<ProjectApiRow>>(`/workspaces/${slug}/projects/${projectSlug}`),
  );
  return mapProject(row, ws?.id ?? slug);
}

export type ProjectUpdatePayload = {
  name?: string;
  description?: string | null;
  visibility?: "public" | "private";
  project_type?: string;
};

export async function updateProject(
  projectSlug: string,
  payload: ProjectUpdatePayload,
  workspaceIdOrSlug?: string,
): Promise<ProjectSummary> {
  if (isMockEnabled()) {
    const list = await listProjects(workspaceIdOrSlug);
    const found = list.find((p) => p.slug === projectSlug);
    if (!found) throw new Error("项目不存在");
    const next: ProjectSummary = {
      ...found,
      ...payload,
      updated_at: new Date().toISOString(),
    };
    mockProjects.set(projectSlug, next);
    return next;
  }
  const slug = await resolveWorkspaceSlug(workspaceIdOrSlug);
  const ws = (await listWorkspaces()).find((w) => w.slug === slug);
  const row = await unwrapApi(
    api.put<ApiEnvelope<ProjectApiRow>>(`/workspaces/${slug}/projects/${projectSlug}`, {
      name: payload.name,
      description: payload.description,
      visibility: payload.visibility,
      project_type: payload.project_type,
    }),
  );
  return mapProject(row, ws?.id ?? slug);
}

export async function archiveProject(
  projectSlug: string,
  workspaceIdOrSlug?: string,
): Promise<void> {
  if (isMockEnabled()) {
    mockProjects.delete(projectSlug);
    return;
  }
  const slug = await resolveWorkspaceSlug(workspaceIdOrSlug);
  await unwrapApi(
    api.post<ApiEnvelope<{ archived: boolean }>>(
      `/workspaces/${slug}/projects/${projectSlug}/archive`,
    ),
  );
}

export async function createProject(
  name: string,
  workspaceIdOrSlug?: string,
  projectType = "general",
  visibility: "public" | "private" = "private",
): Promise<ProjectSummary> {
  if (isMockEnabled()) {
    const project: ProjectSummary = {
      id: `proj-${Date.now()}`,
      slug: name.toLowerCase().replace(/\s+/g, "-"),
      workspace_id: workspaceIdOrSlug ?? "ws-mock-1",
      name,
      type: projectType,
      visibility,
      updated_at: new Date().toISOString(),
    };
    mockProjects.set(project.slug, project);
    return project;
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
