import { useParams } from "react-router-dom";

export function DangerZoneTab() {
  const { projectSlug } = useParams<{ projectSlug: string }>();
  return (
    <div className="rounded-[var(--radius-md)] border border-red-200 bg-red-50 p-4">
      <h2 className="text-lg font-medium text-red-800">危险区</h2>
      <p className="mt-2 text-sm text-red-700">归档或删除项目 {projectSlug}（需管理员权限）。</p>
    </div>
  );
}
