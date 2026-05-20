import { Link } from "react-router-dom";
import type { ProjectItem } from "@/types/workspace";

const typeLabels: Record<string, string> = {
  detection: "检测",
  segmentation: "分割",
  classification: "分类",
  tracking: "跟踪",
  general: "通用",
};

export function ProjectCard({
  workspaceSlug,
  project,
}: {
  workspaceSlug: string;
  project: ProjectItem;
}) {
  const vis = project.visibility === "public" ? "🌐 Public" : project.visibility === "internal" ? "🏢 Internal" : "🔒 Private";
  return (
    <Link
      to={`/workspaces/${workspaceSlug}/projects/${project.slug}/settings/collaborators`}
      className="block rounded-lg border border-white/10 bg-zinc-900/80 p-4 hover:border-white/20"
    >
      <div className="font-medium text-white">{project.name}</div>
      <div className="mt-2 flex flex-wrap gap-2 text-xs text-zinc-400">
        <span className="rounded bg-white/10 px-2 py-0.5">{typeLabels[project.project_type] ?? project.project_type}</span>
        <span>{vis}</span>
      </div>
      {project.updated_at && (
        <div className="mt-2 text-xs text-zinc-500">更新 {new Date(project.updated_at).toLocaleDateString()}</div>
      )}
    </Link>
  );
}
