import type { ProjectFolderItem, ProjectItem } from "@/types/workspace";
import { ProjectCard } from "./ProjectCard";

export function FolderSection({
  workspaceSlug,
  folder,
  projects,
  onNewInFolder,
}: {
  workspaceSlug: string;
  folder: ProjectFolderItem;
  projects: ProjectItem[];
  onNewInFolder?: () => void;
}) {
  return (
    <section className="mb-8">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-zinc-200">📁 {folder.name}</h2>
        {onNewInFolder && (
          <button type="button" className="text-xs text-zinc-400 hover:text-white" onClick={onNewInFolder}>
            + 新建
          </button>
        )}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {projects.map((p) => (
          <ProjectCard key={p.id} workspaceSlug={workspaceSlug} project={p} />
        ))}
      </div>
    </section>
  );
}
