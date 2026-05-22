import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { createProject, listProjects } from "@/api/projects";
import { Skeleton } from "@/components/ui/Skeleton";
import { CreateProjectWizard } from "@/components/wizard/CreateProjectWizard";
import type { ProjectSummary } from "@/types/workspace";
import { ProjectPageEmptyState } from "./ProjectPageEmptyState";
import { ProjectsListView } from "./ProjectsListView";
import type { ProjectTypeOption } from "./ProjectTypeCard";

export function ProjectsHomePage() {
  const [search] = useSearchParams();
  const workspaceId = search.get("workspace") ?? undefined;
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [creating, setCreating] = useState(false);

  async function refresh() {
    const data = await listProjects(workspaceId);
    setProjects(data);
  }

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      try {
        const data = await listProjects(workspaceId);
        if (!cancelled) setProjects(data);
      } catch (e) {
        if (!cancelled) toast.error(e instanceof Error ? e.message : "加载失败");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [workspaceId]);

  async function onQuickCreate(option: ProjectTypeOption) {
    if (creating) return;
    setCreating(true);
    try {
      await createProject(option.label, workspaceId, option.projectType);
      await refresh();
      toast.success(`已创建「${option.label}」项目`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "创建失败");
    } finally {
      setCreating(false);
    }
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
      <>
        <ProjectPageEmptyState
          onNewProject={() => setWizardOpen(true)}
          onQuickCreate={(opt) => void onQuickCreate(opt)}
        />
        <CreateProjectWizard
          workspaceId={workspaceId}
          open={wizardOpen}
          onClose={() => setWizardOpen(false)}
          onCreated={() => void refresh()}
        />
      </>
    );
  }

  return (
    <>
      <ProjectsListView projects={projects} onNewProject={() => setWizardOpen(true)} />
      <CreateProjectWizard
        workspaceId={workspaceId}
        open={wizardOpen}
        onClose={() => setWizardOpen(false)}
        onCreated={() => void refresh()}
      />
    </>
  );
}
