import { useMemo, useState } from "react";
import { Navigate, Outlet, useLocation, useParams } from "react-router-dom";
import { Skeleton } from "@/components/ui/skeleton";
import type { ProjectSummary } from "@/types/workspace";
import { ProjectSidebar } from "./shared/ProjectSidebar";
import type { ProjectTypeId } from "./shared/projectTypes";
import { buildProjectsListHref } from "./shared/projectRouteQuery";
import { useResolveProject } from "./shared/useResolveProject";

type LocationState = {
  visibility?: "public" | "private";
  projectType?: ProjectTypeId;
};

export function ProjectLayout() {
  const { projectSlug } = useParams<{ projectSlug: string }>();
  const location = useLocation();
  const state = (location.state as LocationState | null) ?? {};
  const { project, loading, routeQuery, workspaceSlug } = useResolveProject(projectSlug);
  const [metaPatch] = useState<Partial<ProjectSummary>>({});
  const resolvedProject = useMemo(
    () => (project ? { ...project, ...metaPatch } : null),
    [project, metaPatch],
  );

  const projectType = (state.projectType ?? project?.type ?? "object-detection") as ProjectTypeId;
  const visibility = state.visibility ?? project?.visibility ?? "private";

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

  // Determine active nav from current path
  const path = location.pathname;
  const active = path.includes("/models") ? "models"
    : path.includes("/train") ? "train"
    : path.includes("/upload") ? "upload"
    : path.includes("/annotate") ? "annotate"
    : path.includes("/dataset") ? "dataset"
    : path.includes("/versions") ? "versions"
    : path.includes("/analytics") ? "analytics"
    : path.includes("/classes") ? "classes"
    : "upload";

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-background md:flex-row">
      <ProjectSidebar
        projectName={resolvedProject.name}
        projectId={resolvedProject.id}
        projectType={projectType}
        visibility={visibility}
        active={active as any}
        workspaceSlug={workspaceSlug}
        updatedAt={resolvedProject.updated_at}
      />
      <main className="flex min-h-0 min-w-0 flex-1 flex-col">
        <Outlet />
      </main>
    </div>
  );
}
