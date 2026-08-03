import {
  browseDatasetImages,
  ensureDatasetForProject,
  queryDatasetAnnotations,
} from "@/api/datasets";
import { resolveMediaUrl } from "@/api/client";
import type { DatasetImageItem } from "@/types/api";
import {
  hydrateProjectWorkflow,
  syncProjectAnnotationsFromServer,
  syncProjectImagesFromServer,
  type ProjectImage,
} from "./projectDatasetStore";
import { setProjectDatasetId } from "./projectDataset/storeCore";

const browseRefreshListeners = new Map<string, Set<() => void>>();
const hydrationInflight = new Map<string, Promise<number>>();

export function subscribeDatasetBrowseRefresh(projectSlug: string, listener: () => void): () => void {
  let listeners = browseRefreshListeners.get(projectSlug);
  if (!listeners) {
    listeners = new Set();
    browseRefreshListeners.set(projectSlug, listeners);
  }
  listeners.add(listener);
  return () => {
    listeners?.delete(listener);
    if (listeners?.size === 0) browseRefreshListeners.delete(projectSlug);
  };
}

export function requestDatasetBrowseRefresh(projectSlug: string): void {
  browseRefreshListeners.get(projectSlug)?.forEach((listener) => listener());
}

async function fetchBrowsePreview(
  projectSlug: string,
): Promise<{ items: DatasetImageItem[]; total: number }> {
  const result = await browseDatasetImages(projectSlug, {
    projectSlug,
    page: 1,
    pageSize: 100,
    sort: "newest",
  });
  return { items: result.images, total: result.pagination.total };
}

function toProjectImages(items: DatasetImageItem[]): ProjectImage[] {
  return items.map((item) => ({
    id: item.id,
    name: item.filename,
    previewUrl: resolveMediaUrl(item.preview_url ?? ""),
    annotated: item.annotated ?? false,
  }));
}

/** 从后端数据库同步项目图片列表（替换内存中的图片元数据与预览 URL） */
export async function hydrateProjectDatasetFromServer(
  projectSlug: string,
  projectId: string,
  projectName: string,
): Promise<number> {
  const inflight = hydrationInflight.get(projectSlug);
  if (inflight) return inflight;

  const task = (async () => {
    // Hydrate workflow data (batches + jobs) in parallel with image fetch
    const [, browseResult] = await Promise.all([
      hydrateProjectWorkflow(projectSlug),
      (async () => {
        const dataset = await ensureDatasetForProject(projectId, projectName);
        setProjectDatasetId(projectSlug, dataset.id);
        const { items, total } = await fetchBrowsePreview(projectSlug);
        syncProjectImagesFromServer(projectSlug, toProjectImages(items), total);
        const raw = await queryDatasetAnnotations(
          dataset.id,
          items.map((item) => item.id),
          projectSlug,
        );
        syncProjectAnnotationsFromServer(projectSlug, raw);
        requestDatasetBrowseRefresh(projectSlug);
        return total;
      })(),
    ]);
    return browseResult;
  })();

  hydrationInflight.set(projectSlug, task);
  try {
    return await task;
  } finally {
    if (hydrationInflight.get(projectSlug) === task) {
      hydrationInflight.delete(projectSlug);
    }
  }
}
