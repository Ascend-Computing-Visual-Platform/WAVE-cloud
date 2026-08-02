import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { getProject } from "@/api/projects";
import type { ProjectSummary } from "@/types/workspace";
import { projectRouteQueryFromSearch } from "./projectRouteQuery";

/** 按 slug 拉取项目（不依赖根目录 listProjects，文件夹内项目也可解析）。 */
export function useResolveProject(projectSlug: string | undefined) {
  const [search] = useSearchParams();
  const routeQuery = projectRouteQueryFromSearch(search);
  const requestedWorkspaceSlug = routeQuery.workspace;

  const [project, setProject] = useState<ProjectSummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!projectSlug) {
      /* eslint-disable react-hooks/set-state-in-effect -- slug 清空时复位 */
      setProject(null);
      setLoading(false);
      /* eslint-enable react-hooks/set-state-in-effect */
      return;
    }
    let cancelled = false;
    setLoading(true);
    void getProject(projectSlug, requestedWorkspaceSlug)
      .then((p) => {
        if (!cancelled) setProject(p);
      })
      .catch(() => {
        if (!cancelled) setProject(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [projectSlug, requestedWorkspaceSlug]);

  const workspaceSlug = requestedWorkspaceSlug || project?.workspace_slug;
  return { project, loading, routeQuery, workspaceSlug };
}
