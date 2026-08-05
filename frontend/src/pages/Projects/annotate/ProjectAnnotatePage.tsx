import { useState } from "react";
import { Navigate, useLocation, useParams, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { ProjectAnnotateBoard } from "./ProjectAnnotateBoard";
import {
  ProjectTemplateBuilder,
  ProjectTemplateTopControls,
  type AnnotationSubmitConfig,
  type TopTab,
} from "./template/ProjectTemplateBuilder";
import { useUnsavedAnnotationGuard } from "./useUnsavedAnnotationGuard";
import { pe } from "../shared/projectM3Classes";
import { buildProjectsListHref } from "../shared/projectRouteQuery";
import { useResolveProject } from "../shared/useResolveProject";
import { useProjectDataset } from "../shared/useProjectDataset";
import { AnnotationAssistant } from "./AnnotationAssistant";

export function ProjectAnnotatePage() {
  const { t } = useTranslation("projects");
  const { projectSlug } = useParams<{ projectSlug: string }>();
  const { project, loading, routeQuery, workspaceSlug } = useResolveProject(projectSlug);
  const dataset = useProjectDataset(projectSlug);
  const location = useLocation();
  const [search, setSearch] = useSearchParams();
  const [topTab, setTopTab] = useState<TopTab>("builder");
  const [annotationSubmit, setAnnotationSubmit] = useState<AnnotationSubmitConfig | null>(null);
  const [currentImageId, setCurrentImageId] = useState<string | undefined>();
  const labelBatchId = search.get("batch") ?? undefined;
  const sessionId = search.get("session")?.trim() || null;
  const showBuilder = Boolean(labelBatchId);
  const guardUnsaved = showBuilder && (annotationSubmit?.hasAnyUnsaved ?? false);
  const { confirmLeave } = useUnsavedAnnotationGuard(guardUnsaved);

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

  if (!project) {
    return <Navigate to={buildProjectsListHref(routeQuery)} replace />;
  }

  function openLabelBuilder(batchId: string) {
    const next = new URLSearchParams(search);
    next.set("batch", batchId);
    setSearch(next);
  }

  function closeLabelBuilder() {
    if (!confirmLeave()) return;
    const next = new URLSearchParams(search);
    next.delete("batch");
    setSearch(next);
    setAnnotationSubmit(null);
    setCurrentImageId(undefined);
  }

  function handleSessionReady(id: string) {
    if (!id || search.get("session") === id) return;
    const next = new URLSearchParams(search);
    next.set("session", id);
    setSearch(next, { replace: true });
  }

  return (
    <main className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {showBuilder ? (
          <>
            <header className={cn(pe.pageHeader, "justify-between")}>
              <div className="flex items-center gap-3">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="rounded-full shadow-none"
                  aria-label={t("backToAnnotateBoard")}
                  onClick={closeLabelBuilder}
                >
                  <i className="far fa-arrow-left" aria-hidden />
                </Button>
                <div className={pe.iconFrame}>
                  <i className="far fa-object-group" aria-hidden />
                </div>
                <h1 className={pe.titleMd}>{t("annotatePage.title")}</h1>
              </div>
              <ProjectTemplateTopControls
                topTab={topTab}
                onTopTabChange={setTopTab}
                annotationSubmit={annotationSubmit}
              />
            </header>
            <ProjectTemplateBuilder
              key={labelBatchId ?? "default"}
              workspaceSlug={workspaceSlug}
              projectSlug={projectSlug}
              topTab={topTab}
              batchId={labelBatchId}
              onSubmitConfigChange={setAnnotationSubmit}
              onCurrentImageChange={setCurrentImageId}
            />
          </>
        ) : (
          <ProjectAnnotateBoard
            projectSlug={projectSlug}
            routeQuery={routeQuery}
            onLabelMyself={openLabelBuilder}
          />
        )}
      </div>
      <AnnotationAssistant
        sessionId={sessionId}
        workspaceSlug={workspaceSlug}
        projectSlug={projectSlug}
        datasetId={dataset.datasetId}
        batchId={labelBatchId}
        imageId={currentImageId}
        hasUnsavedChanges={annotationSubmit?.hasAnyUnsaved ?? false}
        currentRoute={`${location.pathname}${location.search}`}
        onSessionReady={handleSessionReady}
      />
    </main>
  );
}
