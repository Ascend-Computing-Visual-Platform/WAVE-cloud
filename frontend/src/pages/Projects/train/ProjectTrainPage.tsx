import { useEffect, useMemo, useState } from "react";
import { Navigate, useLocation, useParams } from "react-router-dom";
import { Skeleton } from "@/components/ui/skeleton";
import { ensureDatasetForProject } from "@/api/datasets";
import { TrainStudioPanel, type TrainStudioProjectBinding } from "@/pages/TrainStudio";
import type { ProjectSummary } from "@/types/workspace";
import { ProjectSidebar } from "../shared/ProjectSidebar";
import type { ProjectTypeId } from "../shared/projectTypes";
import { buildProjectsListHref } from "../shared/projectRouteQuery";
import { useResolveProject } from "../shared/useResolveProject";
import { useHydrateProjectVersions } from "../versions/useHydrateProjectVersions";
import { useProjectVersions } from "../versions/useProjectVersions";

type LocationState = {
  visibility?: "public" | "private";
  projectType?: ProjectTypeId;
};

export function ProjectTrainPage() {
  const { projectSlug } = useParams<{ projectSlug: string }>();
  const location = useLocation();
  const state = (location.state as LocationState | null) ?? {};
  const { project, loading, routeQuery, workspaceSlug } = useResolveProject(projectSlug);
  const [metaPatch, setMetaPatch] = useState<Partial<ProjectSummary>>({});
  const [linkedDatasetId, setLinkedDatasetId] = useState<string | undefined>();
  const resolvedProject = useMemo(
    () => (project ? { ...project, ...metaPatch } : null),
    [project, metaPatch],
  );

  const projectType = (state.projectType ?? project?.type ?? "object-detection") as ProjectTypeId;
  const visibility = state.visibility ?? project?.visibility ?? "private";
  const versionState = useProjectVersions(projectSlug);

  useHydrateProjectVersions(projectSlug, workspaceSlug);

  useEffect(() => {
    if (!resolvedProject?.id || !projectSlug) return;
    let cancelled = false;
    void ensureDatasetForProject(resolvedProject.id, resolvedProject.name)
      .then((dataset) => {
        if (!cancelled) setLinkedDatasetId(dataset.id);
      })
      .catch(() => {
        if (!cancelled) setLinkedDatasetId(projectSlug);
      });

    return () => {
      cancelled = true;
    };
  }, [projectSlug, resolvedProject?.id, resolvedProject?.name]);

  const sortedVersions = useMemo(
    () => [...versionState.versions].sort((a, b) => b.version_num - a.version_num),
    [versionState.versions],
  );

  const trainBinding = useMemo<TrainStudioProjectBinding | undefined>(() => {
    if (!projectSlug || !resolvedProject) return undefined;
    return {
      projectSlug,
      projectName: resolvedProject.name,
      datasetId: linkedDatasetId ?? projectSlug,
      defaultVersionId: sortedVersions[0]?.id,
      versions: sortedVersions.map((version) => ({
        id: version.id,
        label: `${version.name || `v${version.version_num}`} · ${version.image_count} 张图片`,
        imageCount: version.image_count,
        status: version.status,
      })),
      versionsLoading: versionState.loading,
    };
  }, [linkedDatasetId, projectSlug, resolvedProject, sortedVersions, versionState.loading]);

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
      <ProjectSidebar
        projectName={resolvedProject.name}
        projectId={resolvedProject.id}
        projectType={projectType}
        visibility={visibility}
        active="train"
        workspaceSlug={workspaceSlug}
        folderGroupSlug={routeQuery.group}
        updatedAt={resolvedProject.updated_at}
        onMetaChange={handleProjectMetaChange}
      />

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <TrainStudioPanel project={trainBinding} embedded />
      </div>
    </div>
  );
}
