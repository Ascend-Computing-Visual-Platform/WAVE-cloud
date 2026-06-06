import { listProjectVersions } from "@/api/versions";
import { syncVersionsFromServer, setVersionsLoading } from "./projectVersionStore";

const hydrationInflight = new Map<string, Promise<number>>();

/** 从后端数据库同步项目版本列表（替换内存缓存） */
export async function hydrateProjectVersionsFromServer(
  projectSlug: string,
  workspaceSlug: string,
): Promise<number> {
  const inflight = hydrationInflight.get(projectSlug);
  if (inflight) return inflight;

  setVersionsLoading(projectSlug, true);

  const task = (async () => {
    const versions = await listProjectVersions(workspaceSlug, projectSlug);
    await syncVersionsFromServer(projectSlug, versions);
    return versions.length;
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
