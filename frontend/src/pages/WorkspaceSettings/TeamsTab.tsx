import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { createTeam, listTeams } from "@/api/teams";
import type { TeamItem } from "@/types/workspace";

export function TeamsTab() {
  const { slug = "" } = useParams<{ slug: string }>();
  const [teams, setTeams] = useState<TeamItem[]>([]);
  const [name, setName] = useState("");

  const refresh = useCallback(async () => {
    if (!slug) return;
    setTeams(await listTeams(slug));
  }, [slug]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function onCreate() {
    if (!slug || !name.trim()) return;
    await createTeam(slug, name.trim());
    setName("");
    await refresh();
  }

  return (
    <div>
      <div className="mb-4 flex gap-2">
        <input
          className="rounded-md border border-white/10 bg-zinc-900 px-3 py-2 text-sm text-white"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="团队名称"
        />
        <button type="button" className="rounded-md bg-white/10 px-3 py-2 text-sm text-white" onClick={() => void onCreate()}>
          创建团队
        </button>
      </div>
      <ul className="space-y-2">
        {teams.map((t) => (
          <li key={t.id}>
            <Link
              className="text-emerald-400 hover:underline"
              to={`/workspaces/${slug}/settings/teams/${t.slug}`}
            >
              {t.name}
            </Link>
            <span className="ml-2 text-xs text-zinc-500">{t.visibility}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
