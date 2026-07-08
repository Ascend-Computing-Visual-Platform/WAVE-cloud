import { useEffect, useRef } from "react";
import type { ProjectSummary } from "@/types/workspace";
import { hydrateProjectDatasetFromServer } from "./projectDatasetHydration";

/** 进入项目页时从数据库加载图片列表，避免仅依赖浏览器内存 */
export function useHydrateProjectDataset(
  projectSlug: string | undefined,
  project: Pick<ProjectSummary, "id" | "name"> | null | undefined,
): void {
  const hydratedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!projectSlug || !project?.id) return;
    // Guard: only hydrate once per projectSlug (prevents re-render loops)
    if (hydratedRef.current === projectSlug) return;
    hydratedRef.current = projectSlug;

    let cancelled = false;
    void hydrateProjectDatasetFromServer(projectSlug, project.id, project.name).catch(() => {
      if (!cancelled) {
        // 忽略加载失败，页面仍可使用本地缓存
      }
    });

    return () => {
      cancelled = true;
    };
  }, [projectSlug, project?.id, project?.name]);
}
