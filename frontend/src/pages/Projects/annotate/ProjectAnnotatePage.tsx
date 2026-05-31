import { useEffect, useState } from "react";
import { Navigate, useLocation, useParams, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { listProjects } from "@/api/projects";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { ProjectSummary } from "@/types/workspace";
import { ShellSecondarySidebar } from "@/components/shell/ShellSecondarySidebar";
import { ProjectAnnotateBoard } from "./ProjectAnnotateBoard";
import { ProjectSidebar } from "../shared/ProjectSidebar";
import {
  ProjectTemplateBuilder,
  ProjectTemplateTopControls,
  type AnnotationSubmitConfig,
  type TopTab,
} from "./template/ProjectTemplateBuilder";
import { useUnsavedAnnotationGuard } from "./useUnsavedAnnotationGuard";
import { pe } from "../shared/projectM3Classes";
import type { ProjectTypeId } from "../shared/projectTypes";

type LocationState = {
  visibility?: "public" | "private";
  projectType?: ProjectTypeId;
};

export function ProjectAnnotatePage() {
  const { t } = useTranslation("projects");
  const { projectSlug } = useParams<{ projectSlug: string }>();
  const [search] = useSearchParams();
  const location = useLocation();
  const state = (location.state as LocationState | null) ?? {};
  const workspaceSlug = search.get("workspace") ?? undefined;

  const [project, setProject] = useState<ProjectSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [topTab, setTopTab] = useState<TopTab>("builder");
  const [showBuilder, setShowBuilder] = useState(false);
  const [labelBatchId, setLabelBatchId] = useState<string | undefined>();
  const [annotationSubmit, setAnnotationSubmit] = useState<AnnotationSubmitConfig | null>(null);

  const guardUnsaved = showBuilder && (annotationSubmit?.hasAnyUnsaved ?? false);
  const { confirmLeave } = useUnsavedAnnotationGuard(guardUnsaved);

  const projectType = (state.projectType ?? project?.type ?? "object-detection") as ProjectTypeId;
  const visibility = state.visibility ?? project?.visibility ?? "private";

  function handleProjectMetaChange(patch: { name?: string; visibility?: "public" | "private" }) {
    setProject((current) => (current ? { ...current, ...patch } : current));
  }

  useEffect(() => {
    if (!projectSlug) return;
    let cancelled = false;
    void listProjects(workspaceSlug)
      .then((list) => {
        if (cancelled) return;
        setProject(list.find((p) => p.slug === projectSlug) ?? null);
      })
      .catch(() => {
        if (!cancelled) setProject(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [projectSlug, workspaceSlug]);

  if (!projectSlug) {
    return <Navigate to="/projects" replace />;
  }

  if (loading) {
    return (
      <div className="flex h-full min-h-0 items-center justify-center p-8">
        <Skeleton className="h-64 w-full max-w-3xl" />
      </div>
    );
  }

  if (!project) {
    return <Navigate to="/projects" replace />;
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
    <div
      id="projectContainer"
      data-project={project.id}
      className={cn(
        "flex h-full min-h-0 flex-col overflow-hidden bg-background md:flex-row",
        !showBuilder && "uploadContent",
      )}
    >
      <ShellSecondarySidebar>
        <ProjectSidebar
          projectName={project.name}
          projectId={project.id}
          projectType={projectType}
          visibility={visibility}
          active="annotate"
          workspaceSlug={workspaceSlug}
          updatedAt={project.updated_at}
          onMetaChange={handleProjectMetaChange}
        />
      </ShellSecondarySidebar>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          {showBuilder ? (
            <>
              <header
                className={cn(
                  "flex shrink-0 flex-wrap items-center justify-between gap-3 border-b px-4 py-4 md:px-6",
                  pe.outline,
                  "bg-card",
                )}
              >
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
              />
            </>
          ) : (
            <ProjectAnnotateBoard
              projectSlug={projectSlug}
              workspaceSlug={workspaceSlug}
              onLabelMyself={openLabelBuilder}
            />
          )}
      </div>
    </div>
  );
}
