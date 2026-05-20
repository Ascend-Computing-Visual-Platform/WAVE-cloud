import { useParams } from "react-router-dom";
import { archiveProject } from "@/api/projects";

export function DangerZoneTab() {
  const { slug = "", project = "" } = useParams<{ slug: string; project: string }>();

  return (
    <div className="rounded-lg border border-red-500/30 p-4">
      <h2 className="text-sm font-semibold text-red-400">危险操作</h2>
      <button
        type="button"
        className="mt-4 rounded bg-red-600/80 px-3 py-2 text-sm text-white hover:bg-red-600"
        onClick={() => slug && project && void archiveProject(slug, project)}
      >
        归档项目
      </button>
    </div>
  );
}
