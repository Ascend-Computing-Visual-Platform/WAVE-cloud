import { useState } from "react";
import { Navigate, useLocation, useParams } from "react-router-dom";
import { Skeleton } from "@/components/ui/skeleton";
import type { ProjectSummary } from "@/types/workspace";
import { ProjectSidebar } from "../shared/ProjectSidebar";
import type { ProjectTypeId } from "../shared/projectTypes";
import { useProjectDataset } from "../shared/useProjectDataset";
import { buildProjectSegmentHref, buildProjectsListHref } from "../shared/projectRouteQuery";
import { useResolveProject } from "../shared/useResolveProject";
import { DatasetBrowseView } from "./DatasetBrowseView";

type LocationState = {
  visibility?: "public" | "private";
  projectType?: ProjectTypeId;
};

export function ProjectDatasetPage() {
  const { projectSlug } = useParams<{ projectSlug: string }>();
  const location = useLocation();
  const state = (location.state as LocationState | null) ?? {};
  const { project, loading, routeQuery, workspaceSlug } = useResolveProject(projectSlug);
  const [metaPatch, setMetaPatch] = useState<Partial<ProjectSummary>>({});
  const resolvedProject = project ? { ...project, ...metaPatch } : null;

  const projectType = (state.projectType ?? project?.type ?? "object-detection") as ProjectTypeId;
  const visibility = state.visibility ?? project?.visibility ?? "private";

  function handleProjectMetaChange(patch: { name?: string; visibility?: "public" | "private" }) {
    setMetaPatch((prev) => ({ ...prev, ...patch }));
  }
  const dataset = useProjectDataset(projectSlug);

  const uploadHref = projectSlug
    ? buildProjectSegmentHref(projectSlug, "upload", routeQuery)
    : buildProjectsListHref(routeQuery);
  const trainHref = projectSlug
    ? buildProjectSegmentHref(projectSlug, "train", routeQuery)
    : buildProjectsListHref(routeQuery);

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
      <ProjectSidebar
          projectName={resolvedProject.name}
          projectId={resolvedProject.id}
          projectType={projectType}
          visibility={visibility}
          active="dataset"
          workspaceSlug={workspaceSlug}
          folderGroupSlug={routeQuery.group}
          updatedAt={resolvedProject.updated_at}
          onMetaChange={handleProjectMetaChange}
        />

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <DatasetBrowseView
          images={dataset.images}
          uploadHref={uploadHref}
          trainHref={trainHref}
          projectSlug={projectSlug}
        />
      </div>
    </div>
  );
}
