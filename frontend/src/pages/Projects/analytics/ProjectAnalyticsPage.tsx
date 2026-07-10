import { useEffect, useState } from "react";
import { Navigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Skeleton } from "@/components/ui/skeleton";
import { fetchDatasetAnalytics, type DatasetAnalyticsResponse } from "@/api/datasets";
import { buildProjectsListHref } from "../shared/projectRouteQuery";
import { useResolveProject } from "../shared/useResolveProject";
import { useProjectDataset } from "../shared/useProjectDataset";
import { useHydrateProjectDataset } from "../shared/useHydrateProjectDataset";
import { DatasetAnalyticsView } from "./DatasetAnalyticsView";


export function ProjectAnalyticsPage() {
  const { t } = useTranslation("projects");
  const { projectSlug } = useParams<{ projectSlug: string }>();
  const { project, loading, routeQuery } = useResolveProject(projectSlug);
  const resolvedProject = project;

  useHydrateProjectDataset(projectSlug, resolvedProject);
  const rawDataset = useProjectDataset(projectSlug);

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
    <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <DatasetAnalyticsView
          data={analyticsData}
          loading={analyticsLoading}
          error={analyticsError}
          onRegenerate={handleRegenerate}
          projectSlug={projectSlug}
          datasetId={analyticsData?.datasetId}
          rawDataset={rawDataset}
        />
    </main>
  );
}
