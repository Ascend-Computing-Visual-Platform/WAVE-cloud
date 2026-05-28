import { Link } from "react-router-dom";
import { Chip } from "@/components/ui/Chip";
import { cn } from "@/lib/utils";
import type { ProjectSummary } from "@/types/workspace";
import { resolveProjectCoverDisplayUrl } from "../shared/projectDatasetStore";
import { pe } from "../shared/projectM3Classes";
import { useProjectDataset } from "../shared/useProjectDataset";

export function ProjectCard({ project }: { project: ProjectSummary }) {
  useProjectDataset(project.slug);
  const coverUrl = resolveProjectCoverDisplayUrl(project.slug, project.cover_url);

  return (
    <Link
      to={`/projects/${encodeURIComponent(project.slug)}/upload`}
      className="block overflow-hidden rounded-[var(--radius-md)] border border-[var(--outline-variant)] bg-card transition-colors hover:bg-[var(--state-hover)] active:bg-[var(--state-pressed)]"
    >
      {coverUrl ? (
        <div
          className={cn(pe.sidebarCover, "h-28 rounded-none ring-0")}
          style={{ backgroundImage: `url("${coverUrl}")` }}
          role="img"
          aria-label=""
        />
      ) : (
        <div className={cn(pe.sidebarCoverEmpty, "h-28 rounded-none ring-0")} aria-hidden>
          <i className="far fa-image text-3xl text-primary/40" />
        </div>
      )}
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
