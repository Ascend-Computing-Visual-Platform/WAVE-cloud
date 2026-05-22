import { Link } from "react-router-dom";
import { Chip } from "@/components/ui/Chip";
import type { ProjectSummary } from "@/types/workspace";

export function ProjectCard({ project }: { project: ProjectSummary }) {
  return (
    <Link
      to={`/datasets?project=${encodeURIComponent(project.id)}`}
      className="block overflow-hidden rounded-xl border border-border bg-background shadow-none transition-colors hover:border-primary/30 hover:bg-[var(--state-hover)]"
    >
      <div className="flex h-28 items-center justify-center bg-gradient-to-br from-violet-100 to-gray-50">
        {project.cover_url ? (
          <img src={project.cover_url} alt="" className="h-full w-full object-cover" />
        ) : (
          <i className="far fa-image text-3xl text-violet-300" />
        )}
      </div>
      <div className="p-3">
        <h3 className="truncate font-medium text-foreground">{project.name}</h3>
        <div className="mt-2 flex items-center justify-between">
          <Chip color="muted">{project.type}</Chip>
          <span className="text-[10px] text-muted-foreground">
            {new Date(project.updated_at).toLocaleDateString()}
          </span>
        </div>
      </div>
    </Link>
  );
}
