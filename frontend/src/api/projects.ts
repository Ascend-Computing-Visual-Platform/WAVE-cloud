import { api, apiErrorMessage, isMockEnabled, unwrapApi } from "@/api/client";
import { isSiblingNameTaken } from "@/lib/siblingNameUtils";
import { getFolder, listFolders } from "@/api/folders";
import { listWorkspaces } from "@/api/workspaces";
import type { ApiEnvelope } from "@/types/api";
import type { ProjectSummary } from "@/types/workspace";

/** Persisted workflow data stored in Project.workflow_json */
export type ProjectWorkflowData = {
  batches?: unknown[];
  datasetJobs?: unknown[];
};

type ProjectApiRow = {
  id: number | string;
  slug: string;
  name: string;
  project_type?: string;
  visibility?: string;
  description?: string | null;
  folder_id?: number | null;
  updated_at?: string;
  created_at?: string;
};

const mockProjects = new Map<string, ProjectSummary>();

/** Mock：删除文件夹时处理其中项目（仅开发 mock 模式）。 */
export function applyMockFolderDelete(
  folderId: string,
  parentFolderId: string | null,
  projectAction: "move_to_parent" | "archive",
): void {
  for (const [key, p] of mockProjects) {
    if (String(p.folder_id ?? "") !== folderId) continue;
    if (projectAction === "archive") {
      mockProjects.delete(key);
    } else {
      const next = { ...p };
      if (parentFolderId) next.folder_id = Number(parentFolderId);
      else delete next.folder_id;
      mockProjects.set(key, next);
    }
  }
}

function normalizeVisibility(value?: string | null): "public" | "private" {
  return value === "public" ? "public" : "private";
}

function mapProject(
  row: ProjectApiRow,
  workspaceId: string,
  workspaceSlug?: string,
): ProjectSummary {
  return {
    id: String(row.id),
    slug: row.slug,
    workspace_id: workspaceId,
    workspace_slug: workspaceSlug,
    name: row.name,
    type: row.project_type ?? "general",
    visibility: normalizeVisibility(row.visibility),
    description: row.description ?? null,
    folder_id: row.folder_id,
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
    return workspaces[0]!.slug;
  }
  const bySlug = workspaces.find((w) => w.slug === workspaceIdOrSlug);
  if (bySlug) return bySlug.slug;
  const byId = workspaces.find((w) => w.id === workspaceIdOrSlug);
  if (byId) return byId.slug;
  return workspaceIdOrSlug;
}

async function fetchProjects(workspaceIdOrSlug?: string, group?: string): Promise<ProjectSummary[]> {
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
    const allProjects = [...mockProjects.values()];
    if (group) {
      try {
        const folder = await getFolder(group, workspaceIdOrSlug);
        return allProjects.filter((p) => p.folder_id != null && String(p.folder_id) === folder.id);
      } catch {
        return [];
      }
    }
    return allProjects;
  }
  const slug = await resolveWorkspaceSlug(workspaceIdOrSlug);
  const ws = (await listWorkspaces()).find((w) => w.slug === slug);
  const params = new URLSearchParams();
  if (group) params.set("group", group);
  const qs = params.toString();
  const rows = await unwrapApi(
    api.get<ApiEnvelope<ProjectApiRow[]>>(`/workspaces/${slug}/projects${qs ? `?${qs}` : ""}`),
  );
  const workspaceId = ws?.id ?? workspaceIdOrSlug ?? slug;
  const mapped = rows.map((r) => mapProject(r, workspaceId, slug));
  if (!group) {
    return mapped.filter((p) => p.folder_id == null);
  }
  return mapped;
}

export async function listAllProjects(
  workspaceIdOrSlug?: string,
): Promise<ProjectSummary[]> {
  return fetchProjects(workspaceIdOrSlug);
}

export async function listProjects(
  workspaceIdOrSlug?: string,
  group?: string,
): Promise<ProjectSummary[]> {
  const projects = await fetchProjects(workspaceIdOrSlug, group);
  if (group) return projects;
  return projects.filter((project) => project.folder_id == null);
}

export async function getProject(
  projectSlug: string,
  workspaceIdOrSlug?: string,
): Promise<ProjectSummary> {
  if (isMockEnabled()) {
    const found =
      mockProjects.get(projectSlug) ??
      [...mockProjects.values()].find((p) => p.slug === projectSlug);
    if (!found) throw new Error("项目不存在");
    return found;
  }
  const slug = await resolveWorkspaceSlug(workspaceIdOrSlug);
  const ws = (await listWorkspaces()).find((w) => w.slug === slug);
  const row = await unwrapApi(
    api.get<ApiEnvelope<ProjectApiRow>>(`/workspaces/${slug}/projects/${projectSlug}`),
  );
  return mapProject(row, ws?.id ?? slug, slug);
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
    const found =
      mockProjects.get(projectSlug) ??
      [...mockProjects.values()].find((p) => p.slug === projectSlug);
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
  return mapProject(row, ws?.id ?? slug, slug);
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
  folderId?: number,
  folderSlug?: string,
): Promise<ProjectSummary> {
  if (isMockEnabled()) {
    const siblingFolders = await listFolders(workspaceIdOrSlug, folderSlug);
    const siblingProjects = [...mockProjects.values()];
    const siblings = [
      ...siblingFolders.map((f) => f.name),
      ...siblingProjects.map((p) => p.name),
    ];
    if (isSiblingNameTaken(name, siblings)) {
      throw new Error("此目录下已存在同名的文件夹或项目");
    }
    let resolvedFolderId = folderId;
    if (resolvedFolderId == null && folderSlug) {
      try {
        const folder = await getFolder(folderSlug, workspaceIdOrSlug);
        resolvedFolderId = Number(folder.id);
      } catch {
        resolvedFolderId = undefined;
      }
    }
    const project: ProjectSummary = {
      id: `proj-${Date.now()}`,
      slug: name.toLowerCase().replace(/\s+/g, "-"),
      workspace_id: workspaceIdOrSlug ?? "ws-mock-1",
      name,
      type: projectType,
      visibility,
      folder_id: resolvedFolderId,
      updated_at: new Date().toISOString(),
    };
    mockProjects.set(project.slug, project);
    return project;
  }
  const slug = await resolveWorkspaceSlug(workspaceIdOrSlug);
  const ws = (await listWorkspaces()).find((w) => w.slug === slug);
  const body: Record<string, unknown> = {
    name,
    project_type: projectType,
    visibility,
  };
  if (folderId) body.folder_id = folderId;
  if (folderSlug) body.folder_slug = folderSlug;
  try {
    const row = await unwrapApi(
      api.post<ApiEnvelope<ProjectApiRow>>(`/workspaces/${slug}/projects`, body),
    );
    return mapProject(row, ws?.id ?? slug, slug);
  } catch (e: unknown) {
    throw new Error(apiErrorMessage(e, "创建项目失败"), { cause: e });
  }
}

// ---------------------------------------------------------------------------
// Workflow persistence (batches + datasetJobs)
// ---------------------------------------------------------------------------

/** Fetch persisted workflow data for a project. */
export async function getProjectWorkflow(
  projectSlug: string,
  workspaceIdOrSlug?: string,
): Promise<ProjectWorkflowData | null> {
  const slug = await resolveWorkspaceSlug(workspaceIdOrSlug);
  return unwrapApi(
    api.get<ApiEnvelope<ProjectWorkflowData | null>>(
      `/workspaces/${slug}/projects/${projectSlug}/workflow`,
    ),
  );
}

/** Persist workflow data for a project. */
export async function updateProjectWorkflow(
  projectSlug: string,
  data: ProjectWorkflowData,
  workspaceIdOrSlug?: string,
): Promise<void> {
  const slug = await resolveWorkspaceSlug(workspaceIdOrSlug);
  await unwrapApi(
    api.put<ApiEnvelope<ProjectWorkflowData>>(
      `/workspaces/${slug}/projects/${projectSlug}/workflow`,
      { data },
    ),
  );
}

// ---------------------------------------------------------------------------
// Auto-annotation (GPU service)
// ---------------------------------------------------------------------------

/** A single detected box in pixel coordinates, relative to the image origin. */
export type AutoAnnotateBox = {
  class: string;
  confidence: number;
  x: number;
  y: number;
  w: number;
  h: number;
};

export type AutoAnnotateImageResult = {
  image_id: string;
  width: number;
  height: number;
  annotations: AutoAnnotateBox[];
};

export type AutoAnnotateResult = {
  images: AutoAnnotateImageResult[];
  annotated_count: number;
  annotation_total: number;
};

/** Run the GPU auto-annotator over a batch of a project's dataset images. */
export async function autoAnnotateProjectImages(
  projectSlug: string,
  imageIds: string[],
  opts?: {
    modelId?: string;
    confidenceThreshold?: number;
    workspaceIdOrSlug?: string;
  },
): Promise<AutoAnnotateResult> {
  const slug = await resolveWorkspaceSlug(opts?.workspaceIdOrSlug);
  return unwrapApi(
    api.post<ApiEnvelope<AutoAnnotateResult>>(
      `/workspaces/${slug}/projects/${projectSlug}/auto-annotate`,
      {
        image_ids: imageIds,
        model_id: opts?.modelId,
        confidence_threshold: opts?.confidenceThreshold ?? 0.25,
      },
    ),
  );
}
