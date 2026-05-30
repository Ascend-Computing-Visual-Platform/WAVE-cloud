import { useEffect, useState } from "react";
import { Navigate, useLocation, useParams, useSearchParams } from "react-router-dom";
import { listProjects } from "@/api/projects";
import { Skeleton } from "@/components/ui/Skeleton";
import { ShellSecondarySidebar } from "@/components/shell/ShellSecondarySidebar";
import type { ProjectSummary } from "@/types/workspace";
import { ProjectSidebar } from "../shared/ProjectSidebar";
import type { ProjectTypeId } from "../shared/projectTypes";
import { useProjectDataset } from "../shared/useProjectDataset";
import { VersionsGenerateView } from "./VersionsGenerateView";

type LocationState = {
  visibility?: "public" | "private";
  projectType?: ProjectTypeId;
};

export function ProjectVersionsPage() {
  const { projectSlug } = useParams<{ projectSlug: string }>();
  const [search] = useSearchParams();
  const location = useLocation();
  const state = (location.state as LocationState | null) ?? {};
  const workspaceSlug = search.get("workspace") ?? undefined;

  const [project, setProject] = useState<ProjectSummary | null>(null);
  const [loading, setLoading] = useState(true);

  const projectType = (state.projectType ?? project?.type ?? "object-detection") as ProjectTypeId;
  const visibility = state.visibility ?? project?.visibility ?? "private";
  const dataset = useProjectDataset(projectSlug);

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

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-background md:flex-row">
      <ShellSecondarySidebar>
        <ProjectSidebar
          projectName={project.name}
          projectId={project.id}
          projectType={projectType}
          visibility={visibility}
          active="versions"
          workspaceSlug={workspaceSlug}
          updatedAt={project.updated_at}
          onMetaChange={handleProjectMetaChange}
        />
      </ShellSecondarySidebar>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <VersionsGenerateView
          projectSlug={projectSlug}
          workspaceSlug={workspaceSlug}
          dataset={dataset}
        />
      </div>
    </div>
  );
}
