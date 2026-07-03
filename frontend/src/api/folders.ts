import { api, apiErrorMessage, isMockEnabled, unwrapApi } from "@/api/client";
import { isSiblingNameTaken } from "@/lib/siblingNameUtils";
import { listWorkspaces } from "@/api/workspaces";
import type { ApiEnvelope } from "@/types/api";
import type { ProjectFolderItem } from "@/types/workspace";

type FolderApiRow = {
  id: string;
  name: string;
  slug: string;
  parent_id?: number | null;
  parent_slug?: string | null;
  project_count?: number;
  created_at?: string;
  updated_at?: string;
};

export type FolderSummary = ProjectFolderItem & {
  slug: string;
  parent_id?: string | null;
  parent_slug?: string | null;
  project_count: number;
  created_at: string;
  updated_at: string;
};

export type FolderPathCrumb = { name: string; slug: string };

/** 从根到当前文件夹的层级路径（用于面包屑与上一级返回）。 */
export async function resolveFolderPath(
  folderSlug: string,
  workspaceIdOrSlug?: string,
): Promise<FolderPathCrumb[]> {
  const chain: FolderPathCrumb[] = [];
  const seen = new Set<string>();
  let slug: string | undefined = folderSlug;
  while (slug) {
    if (seen.has(slug)) break;
    seen.add(slug);
    const folder = await getFolder(slug, workspaceIdOrSlug);
    chain.unshift({ name: folder.name, slug: folder.slug });
    slug = folder.parent_slug ?? undefined;
  }
  return chain;
}

const mockFolders = new Map<string, FolderSummary>();

function mapFolder(row: FolderApiRow): FolderSummary {
  return {
    id: String(row.id),
    name: row.name,
    slug: row.slug,
    parent_id: row.parent_id != null ? String(row.parent_id) : null,
    parent_slug: row.parent_slug ?? null,
    project_count: row.project_count ?? 0,
    created_at: row.created_at ?? new Date().toISOString(),
    updated_at: row.updated_at ?? new Date().toISOString(),
  };
}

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

export async function getFolder(
  folderSlug: string,
  workspaceIdOrSlug?: string,
): Promise<FolderSummary> {
  if (isMockEnabled()) {
    const found = [...mockFolders.values()].find((f) => f.slug === folderSlug);
    if (!found) throw new Error("文件夹不存在");
    return found;
  }
  const slug = await resolveWorkspaceSlug(workspaceIdOrSlug);
  const row = await unwrapApi(
    api.get<ApiEnvelope<FolderApiRow>>(`/workspaces/${slug}/projects/folders/${folderSlug}`),
  );
  return mapFolder(row);
}

export async function listFolders(
  workspaceIdOrSlug?: string,
  parentFolderSlug?: string,
): Promise<FolderSummary[]> {
  if (isMockEnabled()) {
    return [...mockFolders.values()].filter((f) =>
      parentFolderSlug ? f.parent_slug === parentFolderSlug : !f.parent_slug,
    );
  }
  const slug = await resolveWorkspaceSlug(workspaceIdOrSlug);
  const params = parentFolderSlug ? `?parent=${encodeURIComponent(parentFolderSlug)}` : "";
  try {
    const rows = await unwrapApi(
      api.get<ApiEnvelope<FolderApiRow[]>>(`/workspaces/${slug}/projects/folders${params}`),
    );
    return rows.map(mapFolder);
  } catch (e) {
    if (e instanceof Error && e.message.includes("404")) {
      return [];
    }
    throw e;
  }
}

export async function createFolder(
  name: string,
  workspaceIdOrSlug?: string,
  parentFolderSlug?: string,
): Promise<FolderSummary> {
  if (isMockEnabled()) {
    const siblings = [...mockFolders.values()]
      .filter((f) =>
        parentFolderSlug ? f.parent_slug === parentFolderSlug : !f.parent_slug,
      )
      .map((f) => f.name);
    if (isSiblingNameTaken(name, siblings)) {
      throw new Error("此目录下已存在同名的文件夹或项目");
    }
    const folder: FolderSummary = {
      id: `folder-${Date.now()}`,
      name,
      slug: `mock-${Date.now()}`,
      parent_slug: parentFolderSlug ?? null,
      project_count: 0,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    mockFolders.set(folder.id, folder);
    return folder;
  }
  const slug = await resolveWorkspaceSlug(workspaceIdOrSlug);
  const body: Record<string, string | number> = { name, position: Date.now() };
  if (parentFolderSlug) body.parent_slug = parentFolderSlug;
  try {
    const row = await unwrapApi(
      api.post<ApiEnvelope<FolderApiRow>>(`/workspaces/${slug}/projects/folders`, body),
    );
    return mapFolder(row);
  } catch (e: unknown) {
    if (e instanceof Error && e.message.includes("404")) {
      throw new Error("文件夹功能暂未开放，敬请期待", { cause: e });
    }
    throw new Error(apiErrorMessage(e, "创建文件夹失败"), { cause: e });
  }
}

export async function renameFolder(
  folderSlug: string,
  newName: string,
  workspaceIdOrSlug?: string,
): Promise<FolderSummary> {
  if (isMockEnabled()) {
    const existing = [...mockFolders.values()].find((f) => f.slug === folderSlug);
    if (!existing) throw new Error("文件夹不存在");
    const updated: FolderSummary = {
      ...existing,
      name: newName,
      updated_at: new Date().toISOString(),
    };
    mockFolders.set(existing.id, updated);
    return updated;
  }
  const slug = await resolveWorkspaceSlug(workspaceIdOrSlug);
  try {
    const row = await unwrapApi(
      api.put<ApiEnvelope<FolderApiRow>>(`/workspaces/${slug}/projects/folders/${folderSlug}`, {
        name: newName,
      }),
    );
    return mapFolder(row);
  } catch (e: unknown) {
    if (e instanceof Error && e.message.includes("404")) {
      throw new Error("文件夹功能暂未开放，敬请期待", { cause: e });
    }
    throw new Error(apiErrorMessage(e, "重命名文件夹失败"), { cause: e });
  }
}

export type FolderDeleteProjectAction = "move_to_parent" | "archive";

export async function deleteFolder(
  folderSlug: string,
  workspaceIdOrSlug?: string,
  projectAction: FolderDeleteProjectAction = "move_to_parent",
): Promise<void> {
  if (isMockEnabled()) {
    const existing = [...mockFolders.values()].find((f) => f.slug === folderSlug);
    if (!existing) return;
    const { applyMockFolderDelete } = await import("@/api/projects");
    const parentFolder = existing.parent_slug
      ? [...mockFolders.values()].find((f) => f.slug === existing.parent_slug)
      : undefined;
    if (projectAction === "archive") {
      const subtreeSlugs: string[] = [];
      const queue = [folderSlug];
      const seen = new Set<string>();
      while (queue.length > 0) {
        const slug = queue.shift()!;
        if (seen.has(slug)) continue;
        seen.add(slug);
        subtreeSlugs.push(slug);
        for (const f of mockFolders.values()) {
          if (f.parent_slug === slug) queue.push(f.slug);
        }
      }
      for (const slug of [...subtreeSlugs].reverse()) {
        const folder = [...mockFolders.values()].find((f) => f.slug === slug);
        if (!folder) continue;
        applyMockFolderDelete(folder.id, null, "archive");
        mockFolders.delete(folder.id);
      }
    } else {
      applyMockFolderDelete(
        existing.id,
        parentFolder?.id ?? null,
        projectAction,
      );
      for (const child of [...mockFolders.values()].filter(
        (f) => f.parent_slug === folderSlug,
      )) {
        child.parent_slug = existing.parent_slug;
        mockFolders.set(child.id, child);
      }
      mockFolders.delete(existing.id);
    }
    return;
  }
  const slug = await resolveWorkspaceSlug(workspaceIdOrSlug);
  try {
    await unwrapApi(
      api.delete<ApiEnvelope<{ deleted: boolean }>>(
        `/workspaces/${slug}/projects/folders/${folderSlug}`,
        { data: { project_action: projectAction } },
      ),
    );
  } catch (e) {
    if (e instanceof Error && e.message.includes("404")) {
      throw new Error("文件夹功能暂未开放，敬请期待", { cause: e });
    }
    throw e;
  }
}
