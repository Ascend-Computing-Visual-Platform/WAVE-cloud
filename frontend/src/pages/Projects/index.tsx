<<<<<<< Updated upstream
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { createProject, listProjects } from "@/api/projects";
import { Btn } from "@/components/ui/Btn";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/ui/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";
import type { ProjectSummary } from "@/types/workspace";
import { ProjectCard } from "./ProjectCard";

export function ProjectsHomePage() {
  const [search] = useSearchParams();
  const workspaceId = search.get("workspace") ?? undefined;
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");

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

  async function onCreate() {
    if (!name.trim()) return;
    try {
      const p = await createProject(name.trim(), workspaceId);
      setProjects((prev) => [p, ...prev]);
      setName("");
      toast.success("项目已创建");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "创建失败");
    }
  }

  return (
    <PageContainer>
      <PageHeader
        title="项目"
        description="计算机视觉项目与数据集"
        actions={
          <div className="flex gap-2">
            <input
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
              placeholder="项目名称"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Btn onClick={() => void onCreate()}>新建项目</Btn>
          </div>
        }
      />
      {loading ? (
        <Skeleton className="h-40 w-full" />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {projects.map((p) => (
            <ProjectCard key={p.id} project={p} />
          ))}
        </div>
      )}
    </PageContainer>
=======
import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CreateProjectWizard } from "@/components/wizard/CreateProjectWizard";
import { listFolders, listProjects } from "@/api/projects";
import { getWorkspace } from "@/api/workspaces";
import type { ProjectFolderItem, ProjectItem, WorkspaceItem } from "@/types/workspace";
import { FolderSection } from "./FolderSection";
import { ProjectCard } from "./ProjectCard";

export function ProjectsHomePage() {
  const { slug = "" } = useParams<{ slug: string }>();
  const [ws, setWs] = useState<WorkspaceItem | null>(null);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [folders, setFolders] = useState<ProjectFolderItem[]>([]);
  const [error, setError] = useState<string | undefined>();
  const [wizardOpen, setWizardOpen] = useState(false);

  const refresh = useCallback(async () => {
    if (!slug) return;
    setError(undefined);
    try {
      const [w, ps, fs] = await Promise.all([getWorkspace(slug), listProjects(slug), listFolders(slug)]);
      setWs(w);
      setProjects(ps);
      setFolders(fs);
      localStorage.setItem("last_workspace_slug", slug);
    } catch (e) {
      setError(e instanceof Error ? e.message : "加载失败");
    }
  }, [slug]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const ungrouped = projects.filter((p) => !p.folder_id);

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{ws?.display_name ?? slug}</h1>
          <p className="text-sm text-[var(--color-text-muted)]">工作区项目</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="rounded-[var(--radius-sm)] bg-[var(--color-brand)] px-4 py-2 text-sm text-white"
            onClick={() => setWizardOpen(true)}
          >
            + 新建项目
          </button>
          <Link
            to={`/workspaces/${slug}/settings`}
            className="rounded-[var(--radius-sm)] border border-[var(--color-border)] px-3 py-2 text-sm hover:bg-[var(--color-bg-muted)]"
          >
            设置
          </Link>
        </div>
      </div>
      <CreateProjectWizard
        workspaceSlug={slug}
        open={wizardOpen}
        onClose={() => setWizardOpen(false)}
        onCreated={() => void refresh()}
      />
      {error && <p className="mb-4 text-sm text-red-600">{error}</p>}
      {folders.map((f) => (
        <FolderSection
          key={f.id}
          workspaceSlug={slug}
          folder={f}
          projects={projects.filter((p) => p.folder_id === f.id)}
        />
      ))}
      <section>
        <h2 className="mb-3 text-sm font-semibold text-[var(--color-text-muted)]">未分组项目</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {ungrouped.map((p) => (
            <ProjectCard key={p.id} workspaceSlug={slug} project={p} />
          ))}
        </div>
      </section>
    </div>
>>>>>>> Stashed changes
  );
}
