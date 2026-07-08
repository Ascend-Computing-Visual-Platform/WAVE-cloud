import { useEffect, useState } from "react";
import { browseDatasetImages } from "@/api/datasets";
import { resolveMediaUrl } from "@/api/client";
import type { DatasetImageItem } from "@/types/api";
import type { ProjectSummary } from "@/types/workspace";
import { formatProjectDisplayLabel } from "../shared/projectI18nUtils";
import type { ProjectImage } from "../shared/projectDatasetStore";
import {
  getProjectDataset,
  getProjectImageCount,
  setProjectServerImageTotal,
  subscribeProjectDataset,
} from "../shared/projectDatasetStore";
import { useSyncExternalStore } from "react";
import type { DatasetSortOption } from "../dataset/datasetBrowseUtils";

export const FILTER_ALL = "all";

export const SPLIT_LABELS: Record<string, string> = {
  train: "训练集",
  val: "验证集",
  test: "测试集",
  unlabeled: "未标注",
  unassigned: "未划分",
};

// 使用 i18n 的版本：t("projects:assetLibrarySplitLabels.train") 等

export type WorkspaceImage = ProjectImage & {
  projectSlug: string;
  projectName: string;
  split?: string | null;
  createdAt?: string | null;
};

export function imageKey(img: Pick<WorkspaceImage, "projectSlug" | "id">): string {
  return `${img.projectSlug}:${img.id}`;
}

export function parseImageKey(key: string): { projectSlug: string; imageId: string } {
  const idx = key.indexOf(":");
  return { projectSlug: key.slice(0, idx), imageId: key.slice(idx + 1) };
}

export function groupKeysByProject(keys: Iterable<string>): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const key of keys) {
    const { projectSlug, imageId } = parseImageKey(key);
    const list = map.get(projectSlug) ?? [];
    list.push(imageId);
    map.set(projectSlug, list);
  }
  return map;
}

function toWorkspaceImage(item: DatasetImageItem, project: ProjectSummary): WorkspaceImage {
  return {
    id: item.id,
    name: item.filename,
    previewUrl: resolveMediaUrl(item.preview_url ?? ""),
    annotated: item.annotated ?? false,
    projectSlug: project.slug,
    projectName: formatProjectDisplayLabel(project.name),
    split: item.split,
    createdAt: item.created_at,
  };
}

function matchesClientFilters(
  img: WorkspaceImage,
  {
    q,
    filename,
    split,
  }: {
    q: string;
    filename: string;
    split: string;
  },
): boolean {
  const query = q.trim().toLowerCase();
  const fn = filename.trim().toLowerCase();
  if (query && !img.name.toLowerCase().includes(query) && !img.projectName.toLowerCase().includes(query)) {
    return false;
  }
  if (fn && !img.name.toLowerCase().includes(fn)) return false;
  if (split !== FILTER_ALL) {
    const value = img.split ?? "unassigned";
    if (value !== split) return false;
  }
  return true;
}

function memoryFallbackImages(
  project: ProjectSummary,
  filters: { q: string; filename: string; split: string },
): WorkspaceImage[] {
  const dataset = getProjectDataset(project.slug);
  return dataset.images
    .map((img) => ({
      ...img,
      projectSlug: project.slug,
      projectName: formatProjectDisplayLabel(project.name),
    }))
    .filter((img) => matchesClientFilters(img, filters));
}

async function fetchProjectImages(
  project: ProjectSummary,
  filters: {
    q: string;
    filename: string;
    split: string;
    sort: DatasetSortOption;
  },
): Promise<WorkspaceImage[]> {
  const allImages: WorkspaceImage[] = [];
  try {
    for (let page = 1; ; page += 1) {
      const result = await browseDatasetImages(project.slug, {
        projectSlug: project.slug,
        q: filters.q || undefined,
        filename: filters.filename || undefined,
        split: filters.split === FILTER_ALL ? undefined : filters.split,
        sort: filters.sort,
        page,
        pageSize: 100,
      });
      for (const item of result.images) {
        allImages.push(toWorkspaceImage(item, project));
      }
      if (page >= result.pagination.total_pages) break;
    }
    return allImages;
  } catch {
    return memoryFallbackImages(project, filters);
  }
}

export async function loadWorkspaceImages(
  projects: ProjectSummary[],
  projectFilter: string,
  filters: {
    q: string;
    filename: string;
    split: string;
    sort: DatasetSortOption;
  },
): Promise<WorkspaceImage[]> {
  const targetProjects =
    projectFilter === FILTER_ALL ? projects : projects.filter((p) => p.slug === projectFilter);
  if (targetProjects.length === 0) return [];

  const batches = await Promise.all(targetProjects.map((project) => fetchProjectImages(project, filters)));
  return sortWorkspaceImages(batches.flat(), filters.sort);
}

/** 工作区资产库标签计数：优先使用后端 browse 返回的总数 */
export function useWorkspaceAssetCount(projects: ProjectSummary[]): number {
  const slugKey = projects.map((p) => p.slug).join("\0");
  const [remoteTotal, setRemoteTotal] = useState<number | null>(null);

  const storeTotal = useSyncExternalStore(
    subscribeProjectDataset,
    () => {
      let total = 0;
      for (const p of projects) total += getProjectImageCount(p.slug);
      return total;
    },
    () => 0,
  );

  useEffect(() => {
    if (projects.length === 0) return;

    let cancelled = false;
    void (async () => {
      const totals = await Promise.all(
        projects.map(async (project) => {
          try {
            const result = await browseDatasetImages(project.slug, {
              projectSlug: project.slug,
              page: 1,
              pageSize: 1,
            });
            setProjectServerImageTotal(project.slug, result.pagination.total);
            return result.pagination.total;
          } catch {
            return getProjectImageCount(project.slug);
          }
        }),
      );
      if (!cancelled) setRemoteTotal(totals.reduce((sum, n) => sum + n, 0));
    })();

    return () => {
      cancelled = true;
    };
  }, [slugKey, projects]);

  if (projects.length === 0) return 0;
  return remoteTotal ?? storeTotal;
}

export function sortWorkspaceImages(images: WorkspaceImage[], sortBy: DatasetSortOption): WorkspaceImage[] {
  const list = [...images];
  if (sortBy === "name") {
    list.sort((a, b) => a.name.localeCompare(b.name, "en"));
  } else if (sortBy === "newest") {
    list.sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
  } else if (sortBy === "oldest") {
    list.sort((a, b) => (a.createdAt ?? "").localeCompare(b.createdAt ?? ""));
  }
  return list;
}
