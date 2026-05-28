import { Link } from "react-router-dom";
import { Chip } from "@/components/ui/Chip";
import type { ProjectSummary } from "@/types/workspace";

export function ProjectCard({ project }: { project: ProjectSummary }) {
  return (
    <Link
      to={`/projects/${encodeURIComponent(project.slug)}/upload`}
      className="block overflow-hidden rounded-[var(--radius-md)] border border-[var(--outline-variant)] bg-card transition-colors hover:bg-[var(--state-hover)] active:bg-[var(--state-pressed)]"
    >
      <div className="flex h-28 items-center justify-center bg-[var(--surface-container-high)]">
        {project.cover_url ? (
          <img src={project.cover_url} alt="" className="h-full w-full object-cover" />
        ) : (
          <i className="far fa-image text-3xl text-primary/40" />
        )}
      </div>
      <div className="p-3">
        <h3 className="truncate text-sm font-medium text-foreground">{project.name}</h3>
        <div className="mt-2 flex items-center justify-between gap-2">
          <Chip color="muted" className="rounded-[var(--radius-xs)] text-[11px]">
            {project.type}
          </Chip>
          <span className="text-[10px] text-muted-foreground">
            {new Date(project.updated_at).toLocaleDateString()}
          </span>
        </div>
      </div>
    </Link>
  );
}
