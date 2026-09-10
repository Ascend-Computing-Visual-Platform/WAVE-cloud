import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { listProjects } from "@/api/projects";
import { useActiveWorkspaceId } from "@/components/shell/useActiveWorkspaceId";
import type { ProjectSummary } from "@/types/workspace";
import { ProjectsWorkspaceView } from "./list/ProjectsWorkspaceView";

export function ProjectsHomePage() {
  const navigate = useNavigate();
  const [search, setSearchParams] = useSearchParams();
  const storedWorkspaceId = useActiveWorkspaceId();
  const workspaceId = search.get("workspace") ?? storedWorkspaceId ?? undefined;
  const currentGroup = search.get("group") ?? undefined;

  // 仅有 group 无 workspace 时 API 可能打到错误工作区，补全 query
  useEffect(() => {
    if (!currentGroup || search.get("workspace") || !workspaceId) return;
    const next = new URLSearchParams(search);
    next.set("workspace", workspaceId);
    setSearchParams(next, { replace: true });
  }, [currentGroup, workspaceId, search, setSearchParams]);
  const [refreshKey, setRefreshKey] = useState(0);

  const refreshProjects = useCallback(() => {
    setRefreshKey((k) => k + 1);
  }, []);

  function openCreate() {
    const params = new URLSearchParams();
    if (workspaceId) params.set("workspace", workspaceId);
    if (currentGroup) params.set("group", currentGroup);
    const qs = params.toString();
    void navigate(qs ? `/projects/create?${qs}` : "/projects/create");
  }

  return (
    <ProjectsWorkspaceLoader
      key={`${workspaceId ?? ""}:${currentGroup ?? ""}:${refreshKey}`}
      workspaceId={workspaceId}
      currentGroup={currentGroup}
      onNewProject={() => openCreate()}
      onFolderDeleted={refreshProjects}
    />
  );
}

function ProjectsWorkspaceLoader({
  workspaceId,
  currentGroup,
  onNewProject,
  onFolderDeleted,
}: {
  workspaceId?: string;
  currentGroup?: string;
  onNewProject: () => void;
  onFolderDeleted: () => void;
}) {
  const { t: tc } = useTranslation("common");
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const fetchIdRef = useRef(0);

  useEffect(() => {
    const id = ++fetchIdRef.current;
    let cancelled = false;
    void (async () => {
      setLoading(true);
      try {
        const data = await listProjects(workspaceId, currentGroup);
        if (!cancelled && fetchIdRef.current === id) setProjects(data);
      } catch (e) {
        if (!cancelled) toast.error(e instanceof Error ? e.message : tc("loadFailed"));
      } finally {
        if (!cancelled && fetchIdRef.current === id) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [workspaceId, currentGroup, tc]);

  function handleProjectUpdated(projectId: string, patch: Partial<ProjectSummary>) {
    setProjects((prev) =>
      prev.map((p) => (p.id === projectId ? { ...p, ...patch } : p)),
    );
  }

  function handleProjectRemoved(projectId: string) {
    setProjects((prev) => prev.filter((p) => p.id !== projectId));
    onFolderDeleted();
  }

  return (
    <ProjectsWorkspaceView
      workspaceId={workspaceId}
      projects={projects}
      loading={loading}
      onNewProject={onNewProject}
      onProjectUpdated={handleProjectUpdated}
      onProjectRemoved={handleProjectRemoved}
      onFolderDeleted={onFolderDeleted}
    />
  );
}
