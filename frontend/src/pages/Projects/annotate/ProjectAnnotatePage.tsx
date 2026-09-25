import { useState } from "react";
import { Navigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Skeleton } from "@/components/ui/skeleton";
import { ProjectPageHeader } from "../shared/ProjectPageHeader";
import { ProjectAnnotateBoard } from "./ProjectAnnotateBoard";
import {
  ProjectTemplateBuilder,
  ProjectTemplateTopControls,
  type AnnotationSubmitConfig,
  type TopTab,
} from "./template/ProjectTemplateBuilder";
import { useUnsavedAnnotationGuard } from "./useUnsavedAnnotationGuard";
import { buildProjectsListHref } from "../shared/projectRouteQuery";
import { useResolveProject } from "../shared/useResolveProject";


export function ProjectAnnotatePage() {
  const { t } = useTranslation("projects");
  const { projectSlug } = useParams<{ projectSlug: string }>();
  const { project, loading, routeQuery, workspaceSlug } = useResolveProject(projectSlug);
  const resolvedProject = project;
  const [topTab, setTopTab] = useState<TopTab>("builder");
  const [showBuilder, setShowBuilder] = useState(false);
  const [labelBatchId, setLabelBatchId] = useState<string | undefined>();
  const [annotationSubmit, setAnnotationSubmit] = useState<AnnotationSubmitConfig | null>(null);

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

  if (!resolvedProject) {
    return <Navigate to={buildProjectsListHref(routeQuery)} replace />;
  }

  function openLabelBuilder(batchId: string) {
    setLabelBatchId(batchId);
    setShowBuilder(true);
  }

  function closeLabelBuilder() {
    if (!confirmLeave()) return;
    setShowBuilder(false);
    setLabelBatchId(undefined);
    setAnnotationSubmit(null);
  }

  return (
    <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          {showBuilder ? (
            <>
              <ProjectPageHeader
                icon="far fa-object-group"
                title={t("annotatePage.title")}
                onBack={closeLabelBuilder}
                actions={<ProjectTemplateTopControls
                  topTab={topTab}
                  onTopTabChange={setTopTab}
                  annotationSubmit={annotationSubmit}
                />}
              />
              <ProjectTemplateBuilder
                key={labelBatchId ?? "default"}
                workspaceSlug={workspaceSlug}
                projectSlug={projectSlug}
                projectId={resolvedProject.id}
                projectName={resolvedProject.name}
                topTab={topTab}
                batchId={labelBatchId}
                onSubmitConfigChange={setAnnotationSubmit}
              />
            </>
          ) : (
            <ProjectAnnotateBoard
              projectSlug={projectSlug}
              routeQuery={routeQuery}
              onLabelMyself={openLabelBuilder}
            />
          )}
    </main>
  );
}
