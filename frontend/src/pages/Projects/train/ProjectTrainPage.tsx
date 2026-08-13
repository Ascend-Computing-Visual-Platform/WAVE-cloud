import { useEffect, useMemo, useState } from "react";
import { Navigate, useParams, useSearchParams } from "react-router-dom";
import { Skeleton } from "@/components/ui/skeleton";
import { ensureDatasetForProject } from "@/api/datasets";
import { TrainStudioPanel, type TrainStudioProjectBinding } from "@/pages/TrainStudio";
import { buildProjectsListHref } from "../shared/projectRouteQuery";
import { useResolveProject } from "../shared/useResolveProject";
import { useHydrateProjectVersions } from "../versions/useHydrateProjectVersions";
import { useProjectVersions } from "../versions/useProjectVersions";
import { PipelineCards } from "./canvas/PipelineCards";

export function ProjectTrainPage() {
  const { projectSlug } = useParams<{ projectSlug: string }>();
  const [search] = useSearchParams();
  const { project, loading, routeQuery, workspaceSlug } = useResolveProject(projectSlug);
  const [linkedDatasetId, setLinkedDatasetId] = useState<string | undefined>();

  const resolvedProject = useMemo(
    () => (project ? { ...project } : null),
    [project],
  );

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
    const numericProjectId = Number(resolvedProject.id);
    return {
      ...(Number.isInteger(numericProjectId) && numericProjectId > 0
        ? { projectId: numericProjectId }
        : {}),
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
      modelPreset:
        search.get("source") === "market" && search.get("model") && search.get("task")
          ? {
              modelName: search.get("model")!,
              taskType: search.get("task")! as NonNullable<
                TrainStudioProjectBinding["modelPreset"]
              >["taskType"],
              variant: search.get("variant") ?? undefined,
              checkpoint: search.get("checkpoint") ?? undefined,
            }
          : undefined,
    };
  }, [linkedDatasetId, projectSlug, resolvedProject, search, sortedVersions, versionState.loading]);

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
      <div className="flex-1 overflow-auto">
        <TrainStudioPanel project={trainBinding} />
        <div className="px-4 pb-6 md:px-8">
          <div className="mx-auto max-w-7xl">
            <PipelineCards />
          </div>
        </div>
      </div>
    </main>
  );
}
