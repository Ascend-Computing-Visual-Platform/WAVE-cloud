import type { ProjectFolderItem, ProjectItem } from "@/types/workspace";
import { ProjectCard } from "./ProjectCard";

export function FolderSection({
  workspaceSlug,
  folder,
  projects,
}: {
  workspaceSlug: string;
  folder: ProjectFolderItem;
  projects: ProjectItem[];
}) {
  if (projects.length === 0) return null;
  return (
    <section className="mb-8">
      <h2 className="mb-3 text-sm font-semibold text-[var(--color-text-muted)]">{folder.name}</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {projects.map((p) => (
          <ProjectCard key={p.id} workspaceSlug={workspaceSlug} project={p} />
        ))}
      </div>
    </section>
  );
}
