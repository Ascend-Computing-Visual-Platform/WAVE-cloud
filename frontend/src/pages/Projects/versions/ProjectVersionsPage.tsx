import { useEffect } from "react";
import { Navigate, useParams } from "react-router-dom";
import { Skeleton } from "@/components/ui/skeleton";
import { useProjectDataset } from "../shared/useProjectDataset";
import { buildProjectsListHref } from "../shared/projectRouteQuery";
import { useResolveProject } from "../shared/useResolveProject";
import { VersionsGenerateView } from "./VersionsGenerateView";
import { useHydrateProjectVersions } from "./useHydrateProjectVersions";


export function ProjectVersionsPage() {
  const { projectSlug } = useParams<{ projectSlug: string }>();
  const { project, loading, routeQuery, workspaceSlug } = useResolveProject(projectSlug);
  const resolvedProject = project;
  const dataset = useProjectDataset(projectSlug);

  // 进入版本页时建立 Socket 连接：训练日志实时推送 + 团队协作版本变更同步。
  // 按需连接（其余页面不建立 WebSocket），socket.io-client 随本页懒加载。
  useEffect(() => {
    let cancelled = false;
    import("@/socket/socketClient")
      .then(({ connectSocket }) => {
        if (!cancelled) connectSocket();
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // 进入版本页时从数据库加载版本列表
  useHydrateProjectVersions(projectSlug, workspaceSlug);


  if (!projectSlug) {
    return <Navigate to={buildProjectsListHref(routeQuery)} replace />;
  }

  if (loading) {
    return (
      <div className="flex h-full min-h-0 items-center justify-center p-8">
        <Skeleton className="h-64 w-full max-w-3xl" />
      </div>
    );
  }

  if (!resolvedProject) {
    return <Navigate to={buildProjectsListHref(routeQuery)} replace />;
  }

  return (
    <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <VersionsGenerateView
          projectSlug={projectSlug}
          workspaceSlug={workspaceSlug}
          folderGroupSlug={routeQuery.group}
          dataset={dataset}
        />
    </main>
  );
}
