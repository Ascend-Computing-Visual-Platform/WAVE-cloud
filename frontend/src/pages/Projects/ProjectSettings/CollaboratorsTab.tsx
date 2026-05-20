import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { listCollaborators, setCollaborator } from "@/api/projects";

export function CollaboratorsTab() {
  const { slug = "", project = "" } = useParams<{ slug: string; project: string }>();
  const [rows, setRows] = useState<Array<{ user: { id: number; username: string }; permission: string }>>([]);
  const [userId, setUserId] = useState("");
  const [perm, setPerm] = useState("read");

  const refresh = useCallback(async () => {
    if (!slug || !project) return;
    setRows(await listCollaborators(slug, project));
  }, [slug, project]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function onSave() {
    if (!slug || !project || !userId) return;
    await setCollaborator(slug, project, Number(userId), perm);
    setUserId("");
    await refresh();
  }

  return (
    <div>
      <h1 className="text-lg font-semibold text-white">协作者 — {project}</h1>
      <ul className="mt-4 space-y-2 text-sm">
        {rows.map((r) => (
          <li key={r.user.id} className="text-zinc-200">
            {r.user.username}: {r.permission}
          </li>
        ))}
      </ul>
      <div className="mt-6 flex flex-wrap gap-2">
        <input
          className="rounded border border-white/10 bg-zinc-900 px-2 py-1 text-sm text-white"
          placeholder="用户 ID"
          value={userId}
          onChange={(e) => setUserId(e.target.value)}
        />
        <select className="rounded bg-zinc-800 px-2 py-1 text-sm text-white" value={perm} onChange={(e) => setPerm(e.target.value)}>
          <option value="read">Read</option>
          <option value="write">Write</option>
          <option value="admin">Admin</option>
        </select>
        <button type="button" className="rounded bg-white/10 px-3 py-1 text-sm text-white" onClick={() => void onSave()}>
          添加/更新
        </button>
      </div>
    </div>
  );
}
