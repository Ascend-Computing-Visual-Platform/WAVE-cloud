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
