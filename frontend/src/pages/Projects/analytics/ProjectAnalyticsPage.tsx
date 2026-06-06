import { useEffect, useState } from "react";
import { Navigate, useLocation, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Skeleton } from "@/components/ui/skeleton";
import type { ProjectSummary } from "@/types/workspace";
import { fetchDatasetAnalytics, type DatasetAnalyticsResponse } from "@/api/datasets";
import { ProjectSidebar } from "../shared/ProjectSidebar";
import type { ProjectTypeId } from "../shared/projectTypes";
import { buildProjectsListHref } from "../shared/projectRouteQuery";
import { useResolveProject } from "../shared/useResolveProject";
import { DatasetAnalyticsView } from "./DatasetAnalyticsView";

type LocationState = {
  visibility?: "public" | "private";
  projectType?: ProjectTypeId;
};

export function ProjectAnalyticsPage() {
  const { t } = useTranslation("projects");
  const { projectSlug } = useParams<{ projectSlug: string }>();
  const location = useLocation();
  const state = (location.state as LocationState | null) ?? {};
  const { project, loading, routeQuery, workspaceSlug } = useResolveProject(projectSlug);
  const [metaPatch, setMetaPatch] = useState<Partial<ProjectSummary>>({});
  const resolvedProject = project ? { ...project, ...metaPatch } : null;

  const projectType = (state.projectType ?? project?.type ?? "object-detection") as ProjectTypeId;
  const visibility = state.visibility ?? project?.visibility ?? "private";

  const [analyticsData, setAnalyticsData] = useState<DatasetAnalyticsResponse | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [analyticsError, setAnalyticsError] = useState<string | null>(null);

  useEffect(() => {
    if (!projectSlug) return;
    let cancelled = false;

    void (async () => {
      await Promise.resolve();
      if (cancelled) return;
      setAnalyticsLoading(true);
      setAnalyticsError(null);

      try {
        const data = await fetchDatasetAnalytics(projectSlug);
        if (!cancelled) setAnalyticsData(data);
      } catch (err) {
        if (!cancelled) {
          setAnalyticsError(
            err instanceof Error ? err.message : t("analytics.loadFailed", "加载分析数据失败"),
          );
        }
      } finally {
        if (!cancelled) setAnalyticsLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [projectSlug, t]);

  function handleProjectMetaChange(patch: { name?: string; visibility?: "public" | "private" }) {
    setMetaPatch((prev) => ({ ...prev, ...patch }));
  }

  function handleRegenerate() {
    if (!projectSlug) return;
    setAnalyticsLoading(true);
    setAnalyticsError(null);
    fetchDatasetAnalytics(projectSlug)
      .then((data) => setAnalyticsData(data))
      .catch((err: Error) => setAnalyticsError(err.message ?? t("analytics.loadFailed", "加载分析数据失败")))
      .finally(() => setAnalyticsLoading(false));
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
          active="analytics"
          workspaceSlug={workspaceSlug}
          folderGroupSlug={routeQuery.group}
          updatedAt={resolvedProject.updated_at}
          onMetaChange={handleProjectMetaChange}
        />

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <DatasetAnalyticsView
          data={analyticsData}
          loading={analyticsLoading}
          error={analyticsError}
          onRegenerate={handleRegenerate}
        />
      </div>
    </div>
  );
}
