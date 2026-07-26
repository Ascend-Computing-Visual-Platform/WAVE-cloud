import { useCallback, useEffect, useMemo, useState, startTransition } from "react";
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
import { DataGrid, type GridColDef } from "@/components/ui/datagrid";
import { Button } from "@/components/ui/button";
import { M3Select } from "@/components/ui/select";
import type { ProjectItem, TeamItem, TeamProjectPerm } from "@/types/workspace";
import { settingsPageClass } from "./planBillingConstants";

const PERM_OPTIONS = [
  { value: "none", label: "No access" },
  { value: "read", label: "Read" },
  { value: "write", label: "Write" },
  { value: "admin", label: "Admin" },
];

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

  const onPermChange = useCallback(
    async (projectSlug: string, permission: string) => {
      if (!wsSlug || !teamSlug) return;
      await setTeamProjectPermission(wsSlug, teamSlug, projectSlug, permission);
      await refresh();
    },
    [wsSlug, teamSlug, refresh],
  );

  const permBySlug = Object.fromEntries(perms.map((x) => [x.project_slug, x.permission]));

  const permColumns = useMemo((): GridColDef<TeamProjectPerm>[] => {
    return [
      { field: "project_name", headerName: "项目", flex: 1, minWidth: 160 },
      {
        field: "permission",
        headerName: "权限",
        width: 200,
        sortable: false,
        renderCell: ({ row }) => (
          <M3Select
            value={row.permission}
            onValueChange={(v) => void onPermChange(row.project_slug, v)}
            options={PERM_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
            triggerClassName="h-9 min-w-[8rem]"
          />
        ),
      },
    ];
  }, [onPermChange]);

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
      <p className="mt-4 text-xl font-semibold text-foreground">{teamInfo?.name ?? teamSlug}</p>

      <h2 className="mt-6 text-base font-semibold text-foreground mb-4">团队成员</h2>
      <div className="rounded-xl border border-white/[0.06] bg-[var(--surface-container)] p-5 shadow-none mb-6">
        <ul className="space-y-1 text-sm text-muted-foreground">
          {members.map((m) => (
            <li key={m.user.id}>
              {m.user.username} — {m.role}
            </li>
          ))}
        </ul>
      </div>

      <h2 className="text-base font-semibold text-foreground mb-4">项目权限</h2>
      <div className="rounded-xl border border-white/[0.06] bg-[var(--surface-container)] p-5 shadow-none">
        <DataGrid
          rows={perms}
          columns={permColumns}
          getRowId={(row) => row.project_slug}
          autoHeight
          hideFooter
        />
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <M3Select
            value={addProjectSlug || "_placeholder"}
            onValueChange={(v) => setAddProjectSlug(v === "_placeholder" ? "" : v)}
            aria-label="添加项目访问权"
            triggerClassName="min-w-[12rem]"
            options={[
              { value: "_placeholder", label: "+ 添加项目访问权" },
              ...allProjects
                .filter((p) => !permBySlug[p.slug])
                .map((p) => ({ value: p.slug, label: p.name })),
            ]}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!addProjectSlug}
            onClick={() => void onPermChange(addProjectSlug, "read").then(() => setAddProjectSlug(""))}
          >
            添加
          </Button>
        </div>
      </div>
    </div>
  );
}
