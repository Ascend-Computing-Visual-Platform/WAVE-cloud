import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { listProjects } from "@/api/projects";
import { Skeleton } from "@/components/ui/Skeleton";
import { getActiveWorkspaceId } from "@/components/shell/workspaceActiveStorage";
import type { ProjectSummary } from "@/types/workspace";
import { ProjectPageEmptyState } from "./list/ProjectPageEmptyState";
import { ProjectsListView } from "./list/ProjectsListView";
import type { ProjectTypeOption } from "./list/ProjectTypeCard";

export function ProjectsHomePage() {
  const navigate = useNavigate();
  const { t: tc } = useTranslation("common");
  const [search] = useSearchParams();
  const workspaceId = search.get("workspace") ?? getActiveWorkspaceId() ?? undefined;
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      try {
        const data = await listProjects(workspaceId);
        if (!cancelled) setProjects(data);
      } catch (e) {
        if (!cancelled) toast.error(e instanceof Error ? e.message : tc("loadFailed"));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [workspaceId]);

  function openCreate(type?: ProjectTypeOption) {
    const params = new URLSearchParams();
    if (workspaceId) params.set("workspace", workspaceId);
    if (type) params.set("type", type.projectType);
    const qs = params.toString();
    void navigate(qs ? `/projects/create?${qs}` : "/projects/create");
  }

  if (loading) {
    return (
      <div className="flex h-full min-h-[50vh] items-center justify-center p-8">
        <Skeleton className="h-64 w-full max-w-2xl" />
      </div>
    );
  }

  if (projects.length === 0) {
    return (
      <ProjectPageEmptyState
        onNewProject={() => openCreate()}
        onQuickCreate={(opt) => openCreate(opt)}
      />
    );
  }

  return <ProjectsListView projects={projects} onNewProject={() => openCreate()} />;
}
