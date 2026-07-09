import { useParams } from "react-router-dom";

export function CollaboratorsTab() {
  const { slug, projectSlug } = useParams<{ slug: string; projectSlug: string }>();
  return (
    <div>
      <h2 className="text-lg font-medium">协作者</h2>
      <p className="mt-2 text-sm text-[var(--color-text-muted)]">
        项目 {projectSlug} @ {slug} 的协作者管理即将接入完整 API。
      </p>
    </div>
  );
}

export function DangerZoneTab() {
  const { projectSlug } = useParams<{ projectSlug: string }>();
  return (
    <div className="rounded-[var(--radius-md)] border border-red-200 bg-red-50 p-4 dark:border-red-800/40 dark:bg-red-950/30">
      <h2 className="text-lg font-medium text-red-800 dark:text-red-300">危险区</h2>
      <p className="mt-2 text-sm text-red-700 dark:text-red-400">归档或删除项目 {projectSlug}（需管理员权限）。</p>
    </div>
  );
}
