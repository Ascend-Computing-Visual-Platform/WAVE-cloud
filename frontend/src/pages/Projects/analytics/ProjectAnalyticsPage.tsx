import { useMemo, useState } from "react";
import { Navigate, useLocation, useParams } from "react-router-dom";
import { Skeleton } from "@/components/ui/skeleton";
import { ShellSecondarySidebar } from "@/components/shell/ShellSecondarySidebar";
import type { ProjectSummary } from "@/types/workspace";
import { ProjectSidebar } from "../shared/ProjectSidebar";
import type { ProjectTypeId } from "../shared/projectTypes";
import { useProjectDataset } from "../shared/useProjectDataset";
import { buildProjectsListHref } from "../shared/projectRouteQuery";
import { useResolveProject } from "../shared/useResolveProject";
import { buildDatasetAnalytics } from "./buildDatasetAnalytics";
import { DatasetAnalyticsView } from "./DatasetAnalyticsView";

type LocationState = {
  visibility?: "public" | "private";
  projectType?: ProjectTypeId;
};

export function ProjectAnalyticsPage() {
  const { projectSlug } = useParams<{ projectSlug: string }>();
  const location = useLocation();
  const state = (location.state as LocationState | null) ?? {};
  const { project, loading, routeQuery, workspaceSlug } = useResolveProject(projectSlug);
  const [metaPatch, setMetaPatch] = useState<Partial<ProjectSummary>>({});
  const resolvedProject = project ? { ...project, ...metaPatch } : null;

  const projectType = (state.projectType ?? project?.type ?? "object-detection") as ProjectTypeId;
  const visibility = state.visibility ?? project?.visibility ?? "private";
  const dataset = useProjectDataset(projectSlug);

  const analyticsData = useMemo(() => {
    if (dataset.images.length === 0) return null;
    return buildDatasetAnalytics(dataset);
  }, [dataset]);

  function handleProjectMetaChange(patch: { name?: string; visibility?: "public" | "private" }) {
    setMetaPatch((prev) => ({ ...prev, ...patch }));
  }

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
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-background md:flex-row">
      <ShellSecondarySidebar>
        <ProjectSidebar
          projectName={resolvedProject.name}
          projectId={resolvedProject.id}
          projectType={projectType}
          visibility={visibility}
          active="analytics"
          workspaceSlug={workspaceSlug}
          folderGroupSlug={routeQuery.group}
          updatedAt={resolvedProject.updated_at}
          onMetaChange={handleProjectMetaChange}
        />
      </ShellSecondarySidebar>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <DatasetAnalyticsView data={analyticsData} dataset={dataset} />
      </div>
    </div>
  );
}
