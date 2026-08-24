import { useDeferredValue, useMemo, useState, Suspense } from "react";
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

export type ProjectTabId =
  | "upload"
  | "annotate"
  | "dataset"
  | "versions"
  | "analytics"
  | "train"
  | "models"
  | "test"
  | "deploy";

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

  // Compute segment & deferred BEFORE early returns — hooks must run in
  // the same order on every render.
  const segment = location.pathname.split("/").pop() ?? "upload";
  const deferredSegment = useDeferredValue(segment);
  const isTabTransitioning = segment !== deferredSegment;

  const projectType = (state.projectType ?? project?.type ?? "object-detection") as ProjectTypeId;
  const visibility = state.visibility ?? project?.visibility ?? "private";

  if (loading) {
    // Initial project load — show full-page skeleton. The Outlet is still
    // mounted (behind the skeleton) so React can preload child chunks.
    return (
      <div className="flex h-full min-h-0 items-center justify-center p-8">
        <Skeleton className="h-64 w-full max-w-3xl" />
        <div className="hidden">
          <Outlet />
        </div>
      </div>
    );
  }

  if (!resolvedProject) {
    return <Navigate to={buildProjectsListHref(routeQuery)} replace />;
  }

  // Determine active nav item from the last path segment
  const segments: Record<string, ProjectTabId> = {
    models: "models",
    train: "train",
    test: "test",
    deploy: "deploy",
    upload: "upload",
    annotate: "annotate",
    dataset: "dataset",
    versions: "versions",
    analytics: "analytics",
  };
  const active: ProjectTabId = segments[segment] ?? "upload";

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-background md:flex-row">
      <ProjectSidebar
        projectName={resolvedProject.name}
        projectId={resolvedProject.id}
        projectType={projectType}
        visibility={visibility}
        active={active}
        workspaceSlug={workspaceSlug}
        updatedAt={resolvedProject.updated_at}
      />
      <main className="flex min-h-0 min-w-0 flex-1 flex-col">
        {isTabTransitioning ? (
          <div className="flex h-full min-h-0 items-center justify-center p-8">
            <Skeleton className="h-64 w-full max-w-3xl" />
          </div>
        ) : (
          <Suspense
            fallback={
              <div className="flex h-full min-h-0 items-center justify-center p-8">
                <Skeleton className="h-64 w-full max-w-3xl" />
              </div>
            }
          >
            <Outlet />
          </Suspense>
        )}
      </main>
    </div>
  );
}
