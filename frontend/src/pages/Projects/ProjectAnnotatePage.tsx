import { useEffect, useState } from "react";
import { Navigate, useLocation, useParams, useSearchParams } from "react-router-dom";
import { listProjects } from "@/api/projects";
import { Skeleton } from "@/components/ui/Skeleton";
import { cn } from "@/lib/utils";
import type { ProjectSummary } from "@/types/workspace";
import { ShellSecondarySidebar } from "@/components/shell/ShellSecondarySidebar";
import { ProjectSidebar } from "./ProjectSidebar";
import {
  ProjectTemplateBuilder,
  ProjectTemplateTopControls,
  type TopTab,
} from "./ProjectTemplateBuilder";
import { pe } from "./projectM3Classes";
import type { ProjectTypeId } from "./projectTypes";

type LocationState = {
  visibility?: "public" | "private";
  projectType?: ProjectTypeId;
};

export function ProjectAnnotatePage() {
  const { projectSlug } = useParams<{ projectSlug: string }>();
  const [search] = useSearchParams();
  const location = useLocation();
  const state = (location.state as LocationState | null) ?? {};
  const workspaceSlug = search.get("workspace") ?? undefined;

  const [project, setProject] = useState<ProjectSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [topTab, setTopTab] = useState<TopTab>("builder");
  const [advancedMode, setAdvancedMode] = useState(false);

  const projectType = (state.projectType ?? project?.type ?? "object-detection") as ProjectTypeId;
  const visibility = state.visibility ?? "public";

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

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-background">
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <div className="hidden shrink-0 md:flex md:h-full">
          <ShellSecondarySidebar>
            <ProjectSidebar
              projectName={project.name}
              projectType={projectType}
              visibility={visibility}
              active="annotate"
              workspaceSlug={workspaceSlug}
            />
          </ShellSecondarySidebar>
        </div>

        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <header
            className={cn(
              "flex shrink-0 flex-wrap items-center justify-between gap-3 border-b px-4 py-4 md:px-6",
              pe.outline,
              "bg-card",
            )}
          >
            <div className="flex items-center gap-3">
              <div className={pe.iconFrame}>
                <i className="far fa-object-group" aria-hidden />
              </div>
              <h1 className={pe.titleMd}>标注</h1>
            </div>
            <ProjectTemplateTopControls
              topTab={topTab}
              onTopTabChange={setTopTab}
              advancedMode={advancedMode}
              onAdvancedModeChange={setAdvancedMode}
            />
          </header>

          <ProjectTemplateBuilder
            workspaceSlug={workspaceSlug}
            projectSlug={projectSlug}
            topTab={topTab}
          />
        </div>
      </div>
    </div>
  );
}
