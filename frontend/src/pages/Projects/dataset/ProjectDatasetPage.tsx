import { Navigate, useParams } from "react-router-dom";
import { Skeleton } from "@/components/ui/skeleton";
import { useProjectDataset } from "../shared/useProjectDataset";
import { buildProjectSegmentHref, buildProjectsListHref } from "../shared/projectRouteQuery";
import { useResolveProject } from "../shared/useResolveProject";
import { DatasetBrowseView } from "./DatasetBrowseView";


export function ProjectDatasetPage() {
  const { projectSlug } = useParams<{ projectSlug: string }>();
  const { project, loading, routeQuery } = useResolveProject(projectSlug);
  const resolvedProject = project;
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
    <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <DatasetBrowseView
          images={dataset.images}
          uploadHref={uploadHref}
          trainHref={trainHref}
          projectSlug={projectSlug}
        />
    </main>
  );
}
