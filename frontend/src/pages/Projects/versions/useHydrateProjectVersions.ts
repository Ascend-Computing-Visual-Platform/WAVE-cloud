import { useEffect } from "react";
import { hydrateProjectVersionsFromServer } from "./projectVersionHydration";

/** 进入版本页时从数据库加载版本列表，避免仅依赖浏览器内存 */
export function useHydrateProjectVersions(
  projectSlug: string | undefined,
  workspaceSlug: string | undefined,
): void {
  useEffect(() => {
    if (!projectSlug || !workspaceSlug) return;

    let cancelled = false;
    void hydrateProjectVersionsFromServer(projectSlug, workspaceSlug).catch(() => {
      if (!cancelled) {
        // 忽略加载失败，页面仍可使用本地缓存
      }
    });

    return () => {
      cancelled = true;
    };
  }, [projectSlug, workspaceSlug]);
}
