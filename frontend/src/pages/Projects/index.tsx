import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { createProject, listFolders, listProjects } from "@/api/projects";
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
  const [newName, setNewName] = useState("");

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

  async function onCreate() {
    if (!slug || !newName.trim()) return;
    try {
      await createProject(slug, newName.trim());
      setNewName("");
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "创建失败");
    }
  }

  const ungrouped = projects.filter((p) => !p.folder_id);

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-white">{ws?.display_name ?? slug}</h1>
          <p className="text-sm text-zinc-400">工作区项目</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            className="rounded-md border border-white/10 bg-zinc-900 px-3 py-2 text-sm text-white"
            placeholder="新项目名称"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
          <button
            type="button"
            className="rounded-md bg-emerald-600 px-3 py-2 text-sm text-white hover:bg-emerald-500"
            onClick={() => void onCreate()}
          >
            + 新建项目
          </button>
          <Link
            to={`/workspaces/${slug}/settings`}
            className="rounded-md border border-white/15 px-3 py-2 text-sm text-zinc-200 hover:bg-white/5"
          >
            设置
          </Link>
        </div>
      </div>
      {error && <p className="mb-4 text-sm text-red-400">{error}</p>}
      {folders.map((f) => (
        <FolderSection
          key={f.id}
          workspaceSlug={slug}
          folder={f}
          projects={projects.filter((p) => p.folder_id === f.id)}
        />
      ))}
      <section>
        <h2 className="mb-3 text-sm font-semibold text-zinc-400">未分组项目</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {ungrouped.map((p) => (
            <ProjectCard key={p.id} workspaceSlug={slug} project={p} />
          ))}
        </div>
      </section>
    </div>
  );
}
