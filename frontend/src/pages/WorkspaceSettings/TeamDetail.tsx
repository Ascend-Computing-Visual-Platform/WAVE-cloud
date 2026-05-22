import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { listProjects } from "@/api/projects";
import {
  getTeam,
  listTeamMembers,
  listTeamProjects,
  setTeamProjectPermission,
  type TeamMemberRow,
} from "@/api/teams";
import type { ProjectItem, TeamItem, TeamProjectPerm } from "@/types/workspace";

const PERM_OPTIONS = [
  { value: "none", label: "No access" },
  { value: "read", label: "Read" },
  { value: "write", label: "Write" },
  { value: "admin", label: "Admin" },
];

export function TeamDetailPage() {
  const { slug = "", team = "" } = useParams<{ slug: string; team: string }>();
  const [teamInfo, setTeamInfo] = useState<TeamItem | null>(null);
  const [members, setMembers] = useState<TeamMemberRow[]>([]);
  const [perms, setPerms] = useState<TeamProjectPerm[]>([]);
  const [allProjects, setAllProjects] = useState<ProjectItem[]>([]);
  const [addProjectSlug, setAddProjectSlug] = useState("");

  const refresh = useCallback(async () => {
    if (!slug || !team) return;
    const [t, m, p, ap] = await Promise.all([
      getTeam(slug, team),
      listTeamMembers(slug, team),
      listTeamProjects(slug, team),
      listProjects(slug),
    ]);
    setTeamInfo(t);
    setMembers(m);
    setPerms(p);
    setAllProjects(ap);
  }, [slug, team]);

  useEffect(() => {
    if (!slug || !team) return;
    let cancelled = false;
    void Promise.all([
      getTeam(slug, team),
      listTeamMembers(slug, team),
      listTeamProjects(slug, team),
      listProjects(slug),
    ])
      .then(([t, m, p, ap]) => {
        if (cancelled) return;
        setTeamInfo(t);
        setMembers(m);
        setPerms(p);
        setAllProjects(ap);
      })
      .catch(() => {
        if (!cancelled) {
          setTeamInfo(null);
          setMembers([]);
          setPerms([]);
          setAllProjects([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [slug, team]);

  async function onPermChange(projectSlug: string, permission: string) {
    if (!slug || !team) return;
    await setTeamProjectPermission(slug, team, projectSlug, permission);
    await refresh();
  }

  const permBySlug = Object.fromEntries(perms.map((x) => [x.project_slug, x.permission]));

  return (
    <div>
      <Link to={`/workspaces/${slug}/settings/teams`} className="text-sm text-zinc-400 hover:text-white">
        ← 团队列表
      </Link>
      <h1 className="mt-4 text-xl font-semibold text-white">{teamInfo?.name ?? team}</h1>
      <h2 className="mt-6 text-sm font-semibold text-zinc-300">团队成员</h2>
      <ul className="mt-2 space-y-1 text-sm text-zinc-200">
        {members.map((m) => (
          <li key={m.user.id}>
            {m.user.username} — {m.role}
          </li>
        ))}
      </ul>
      <h2 className="mt-8 text-sm font-semibold text-zinc-300">项目权限</h2>
      <table className="mt-2 w-full text-sm">
        <thead className="text-zinc-400">
          <tr>
            <th className="py-2 text-left">项目</th>
            <th>权限</th>
          </tr>
        </thead>
        <tbody>
          {perms.map((row) => (
            <tr key={row.project_slug} className="border-t border-white/10">
              <td className="py-2 text-white">{row.project_name}</td>
              <td>
                <select
                  className="rounded bg-zinc-800 px-2 py-1 text-white"
                  value={row.permission}
                  onChange={(e) => void onPermChange(row.project_slug, e.target.value)}
                >
                  {PERM_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-4 flex gap-2">
        <select
          className="rounded bg-zinc-800 px-2 py-1 text-white text-sm"
          value={addProjectSlug}
          onChange={(e) => setAddProjectSlug(e.target.value)}
        >
          <option value="">+ 添加项目访问权</option>
          {allProjects
            .filter((p) => !permBySlug[p.slug])
            .map((p) => (
              <option key={p.slug} value={p.slug}>
                {p.name}
              </option>
            ))}
        </select>
        <button
          type="button"
          className="rounded bg-background/10 px-3 py-1 text-sm text-white"
          disabled={!addProjectSlug}
          onClick={() => void onPermChange(addProjectSlug, "read").then(() => setAddProjectSlug(""))}
        >
          添加
        </button>
      </div>
    </div>
  );
}
