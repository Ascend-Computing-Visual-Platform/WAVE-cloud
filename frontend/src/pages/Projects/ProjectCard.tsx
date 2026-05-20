import { Link } from "react-router-dom";
<<<<<<< Updated upstream
import { Chip } from "@/components/ui/Chip";
import type { ProjectSummary } from "@/types/workspace";

export function ProjectCard({ project }: { project: ProjectSummary }) {
  return (
    <Link
      to={`/datasets`}
      className="block overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm transition-shadow hover:shadow-md"
    >
      <div className="flex h-28 items-center justify-center bg-gradient-to-br from-violet-100 to-gray-50">
        {project.cover_url ? (
          <img src={project.cover_url} alt="" className="h-full w-full object-cover" />
        ) : (
          <i className="far fa-image text-3xl text-violet-300" />
        )}
      </div>
      <div className="p-3">
        <h3 className="truncate font-medium text-gray-900">{project.name}</h3>
        <div className="mt-2 flex items-center justify-between">
          <Chip color="gray">{project.type}</Chip>
          <span className="text-[10px] text-gray-400">
            {new Date(project.updated_at).toLocaleDateString()}
          </span>
        </div>
      </div>
=======
import { Skeleton } from "@/components/ui/Skeleton";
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
  const vis =
    project.visibility === "public"
      ? "公开"
      : project.visibility === "internal"
        ? "内部"
        : "私有";
  const progress = project.train_progress ?? null;

  return (
    <Link
      to={`/workspaces/${workspaceSlug}/projects/${project.slug}/settings/collaborators`}
      className="block rounded-[var(--radius-md)] border border-[var(--color-border)] bg-white p-4 shadow-sm transition hover:border-[var(--color-brand)]"
    >
      <div className="font-medium text-[var(--color-text)]">{project.name}</div>
      <div className="mt-2 flex flex-wrap gap-2 text-xs text-[var(--color-text-muted)]">
        <span className="rounded bg-[var(--color-brand-muted)] px-2 py-0.5 text-[var(--color-brand)]">
          {typeLabels[project.project_type] ?? project.project_type}
        </span>
        <span>{vis}</span>
      </div>
      {progress !== null ? (
        <div className="mt-3">
          <div className="flex justify-between text-xs text-[var(--color-text-muted)]">
            <span>训练进度</span>
            <span>{Math.round(progress * 100)}%</span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[var(--color-bg-muted)]">
            <div
              className="h-full bg-[var(--color-brand)]"
              style={{ width: `${Math.min(100, progress * 100)}%` }}
            />
          </div>
        </div>
      ) : (
        <div className="mt-3">
          <Skeleton className="h-1.5 w-full" />
          <p className="mt-1 text-xs text-[var(--color-text-muted)]">暂无训练任务</p>
        </div>
      )}
      {project.updated_at && (
        <div className="mt-2 text-xs text-[var(--color-text-muted)]">
          更新 {new Date(project.updated_at).toLocaleDateString()}
          {project.dataset_version ? ` · 数据集 ${project.dataset_version}` : ""}
        </div>
      )}
>>>>>>> Stashed changes
    </Link>
  );
}
