import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { listProjects } from "@/api/projects";
import { useActiveWorkspaceId } from "@/components/shell/useActiveWorkspaceId";
import type { ProjectSummary } from "@/types/workspace";
import { ProjectsWorkspaceView } from "./list/ProjectsWorkspaceView";
import type { ProjectTypeOption } from "./list/ProjectTypeCard";

export function ProjectsHomePage() {
  const navigate = useNavigate();
  const { t: tc } = useTranslation("common");
  const [search] = useSearchParams();
  const storedWorkspaceId = useActiveWorkspaceId();
  const workspaceId = search.get("workspace") ?? storedWorkspaceId ?? undefined;
  const currentGroup = search.get("group") ?? undefined;
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      try {
        const data = await listProjects(workspaceId, currentGroup);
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
  }, [workspaceId, currentGroup, tc]);

  function openCreate(type?: ProjectTypeOption) {
    const params = new URLSearchParams();
    if (workspaceId) params.set("workspace", workspaceId);
    if (currentGroup) params.set("group", currentGroup);
    if (type) params.set("type", type.projectType);
    const qs = params.toString();
    void navigate(qs ? `/projects/create?${qs}` : "/projects/create");
  }

  function handleProjectUpdated(projectId: string, patch: Partial<ProjectSummary>) {
    setProjects((prev) =>
      prev.map((p) => (p.id === projectId ? { ...p, ...patch } : p)),
    );
  }

  function handleProjectRemoved(projectId: string) {
    setProjects((prev) => prev.filter((p) => p.id !== projectId));
  }

  return (
    <ProjectsWorkspaceView
      key={workspaceId}
      workspaceId={workspaceId}
      projects={projects}
      loading={loading}
      onNewProject={() => openCreate()}
      onQuickCreate={(opt) => openCreate(opt)}
      onProjectUpdated={handleProjectUpdated}
      onProjectRemoved={handleProjectRemoved}
    />
  );
}
