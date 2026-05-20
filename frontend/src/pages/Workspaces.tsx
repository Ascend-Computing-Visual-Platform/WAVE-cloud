import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { createWorkspace, listWorkspaces } from "@/api/workspaces";
import type { WorkspaceItem } from "@/types/workspace";

export function WorkspacesPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState<WorkspaceItem[]>([]);
  const [name, setName] = useState("");

  const refresh = useCallback(async () => {
    setItems(await listWorkspaces());
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function onCreate() {
    if (!name.trim()) return;
    const ws = await createWorkspace(name.trim());
    navigate(`/workspaces/${ws.slug}/projects`);
  }

  return (
    <div>
      <h1 className="text-xl font-semibold text-white">工作区</h1>
      <div className="mt-4 flex gap-2">
        <input
          className="rounded border border-white/10 bg-zinc-900 px-3 py-2 text-sm text-white"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="新工作区名称"
        />
        <button type="button" className="rounded bg-emerald-600 px-3 py-2 text-sm text-white" onClick={() => void onCreate()}>
          创建
        </button>
      </div>
      <ul className="mt-6 space-y-2">
        {items.map((w) => (
          <li key={w.id}>
            <Link className="text-emerald-400 hover:underline" to={`/workspaces/${w.slug}/projects`}>
              {w.display_name}
            </Link>
            <span className="ml-2 text-xs text-zinc-500">
              {w.project_count ?? 0} 项目 · {w.member_count ?? 0} 成员
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
