import { useCallback, useEffect, useState, startTransition } from "react";
import { Link, useParams } from "react-router-dom";
import { listProjects } from "@/api/projects";
import {
  getTeam,
  listTeamMembers,
  listTeamProjects,
  setTeamProjectPermission,
  type TeamMemberRow,
} from "@/api/teams";
import { getActiveWorkspaceId } from "@/components/shell/workspaceActiveStorage";
import type { ProjectItem, TeamItem, TeamProjectPerm } from "@/types/workspace";

const PERM_OPTIONS = [
  { value: "none", label: "No access" },
  { value: "read", label: "Read" },
  { value: "write", label: "Write" },
  { value: "admin", label: "Admin" },
];

const settingsPageClass = "w-full p-6 pb-10 md:px-8";

export function TeamDetailPage() {
  const { teamSlug = "" } = useParams<{ teamSlug: string }>();
  const wsSlug = getActiveWorkspaceId() ?? "";
  const [teamInfo, setTeamInfo] = useState<TeamItem | null>(null);
  const [members, setMembers] = useState<TeamMemberRow[]>([]);
  const [perms, setPerms] = useState<TeamProjectPerm[]>([]);
  const [allProjects, setAllProjects] = useState<ProjectItem[]>([]);
  const [addProjectSlug, setAddProjectSlug] = useState("");

  const refresh = useCallback(async () => {
    if (!wsSlug || !teamSlug) return;
    const [t, m, p, ap] = await Promise.all([
      getTeam(wsSlug, teamSlug),
      listTeamMembers(wsSlug, teamSlug),
      listTeamProjects(wsSlug, teamSlug),
      listProjects(wsSlug),
    ]);
    setTeamInfo(t);
    setMembers(m);
    setPerms(p);
    setAllProjects(ap);
  }, [wsSlug, teamSlug]);

  useEffect(() => {
    if (!wsSlug || !teamSlug) return;
    let cancelled = false;
    startTransition(() => {
      void refresh().catch(() => {
        if (!cancelled) {
          setTeamInfo(null);
          setMembers([]);
          setPerms([]);
          setAllProjects([]);
        }
      });
    });
    return () => {
      cancelled = true;
    };
  }, [wsSlug, teamSlug, refresh]);

  async function onPermChange(projectSlug: string, permission: string) {
    if (!wsSlug || !teamSlug) return;
    await setTeamProjectPermission(wsSlug, teamSlug, projectSlug, permission);
    await refresh();
  }

  const permBySlug = Object.fromEntries(perms.map((x) => [x.project_slug, x.permission]));

  if (!wsSlug) {
    return (
      <div className={settingsPageClass}>
        <p className="text-sm text-muted-foreground">请先在侧栏选择工作区</p>
      </div>
    );
  }

  return (
    <div className={settingsPageClass}>
      <Link
        to="/workspace-settings/teams"
        className="text-sm text-muted-foreground hover:text-foreground"
      >
        ← 团队列表
      </Link>
      <h1 className="mt-4 text-xl font-semibold text-foreground">{teamInfo?.name ?? teamSlug}</h1>
      <h2 className="mt-6 text-sm font-semibold text-foreground">团队成员</h2>
      <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
        {members.map((m) => (
          <li key={m.user.id}>
            {m.user.username} — {m.role}
          </li>
        ))}
      </ul>
      <h2 className="mt-8 text-sm font-semibold text-foreground">项目权限</h2>
      <table className="mt-2 w-full text-sm">
        <thead className="text-muted-foreground">
          <tr>
            <th className="py-2 text-left">项目</th>
            <th>权限</th>
          </tr>
        </thead>
        <tbody>
          {perms.map((row) => (
            <tr key={row.project_slug} className="border-t border-border">
              <td className="py-2 text-foreground">{row.project_name}</td>
              <td>
                <select
                  className="rounded-md border border-border bg-card px-2 py-1 text-foreground"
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
          className="rounded-md border border-border bg-card px-2 py-1 text-sm text-foreground"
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
          className="rounded-md border border-border px-3 py-1 text-sm text-foreground hover:bg-[var(--state-hover)]"
          disabled={!addProjectSlug}
          onClick={() => void onPermChange(addProjectSlug, "read").then(() => setAddProjectSlug(""))}
        >
          添加
        </button>
      </div>
    </div>
  );
}
