import { useCallback, useEffect, useMemo, useState, startTransition } from "react";
import { toast } from "sonner";
import {
  createWorkspaceInviteLink,
  fetchWorkspaceMembers,
  getWorkspace,
  getWorkspaceInviteLink,
  inviteWorkspaceMembers,
  workspaceInviteUrl,
  type WorkspaceMember,
} from "@/api/workspaces";
import { getActiveWorkspaceId } from "@/components/shell/workspaceActiveStorage";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/Skeleton";
import { cn } from "@/lib/utils";
import { notifyComingSoon } from "@/lib/uiFeedback";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { WorkspaceSettingsTitle } from "./WorkspaceSettingsTitle";

const settingsPageClass = "w-full p-6 pb-10 md:px-8";

const INVITE_ROLES = [
  { value: "admin", label: "Admin" },
  { value: "member", label: "Member" },
] as const;

function displayRole(role: string) {
  if (role === "owner" || role === "admin") return "Admin";
  return role.charAt(0).toUpperCase() + role.slice(1);
}

export function WorkspaceMembersTab() {
  const wsSlug = getActiveWorkspaceId();
  const [workspaceName, setWorkspaceName] = useState("Workspace");
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [seatsAvailable, setSeatsAvailable] = useState(0);
  const [loading, setLoading] = useState(true);
  const [inviteEmails, setInviteEmails] = useState("");
  const [inviteRole, setInviteRole] = useState<(typeof INVITE_ROLES)[number]["value"]>("admin");
  const [linkRole, setLinkRole] = useState<(typeof INVITE_ROLES)[number]["value"]>("admin");
  const [inviteToken, setInviteToken] = useState<string | null>(null);
  const [inviteLoading, setInviteLoading] = useState(false);
  const [sortBy, setSortBy] = useState<"name" | "role">("name");
  const [roleFilter, setRoleFilter] = useState("");

  const refresh = useCallback(async () => {
    if (!wsSlug) {
      setMembers([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [ws, payload, link] = await Promise.all([
        getWorkspace(wsSlug),
        fetchWorkspaceMembers(wsSlug),
        getWorkspaceInviteLink(wsSlug).catch(() => null),
      ]);
      setWorkspaceName(ws.name);
      setMembers(payload.members);
      setSeatsAvailable(payload.seats_available);
      setInviteToken(link?.token ?? null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [wsSlug]);

  useEffect(() => {
    startTransition(() => {
      void refresh();
    });
  }, [refresh]);

  const sortedMembers = useMemo(() => {
    let list = [...members];
    if (roleFilter) {
      list = list.filter((m) => displayRole(m.role) === roleFilter);
    }
    list.sort((a, b) => {
      if (sortBy === "role") {
        return displayRole(a.role).localeCompare(displayRole(b.role));
      }
      const an = a.display_name || a.username;
      const bn = b.display_name || b.username;
      return an.localeCompare(bn);
    });
    return list;
  }, [members, sortBy, roleFilter]);

  const inviteRoleLabel =
    INVITE_ROLES.find((r) => r.value === inviteRole)?.label ?? "Admin";
  const linkRoleLabel = INVITE_ROLES.find((r) => r.value === linkRole)?.label ?? "Admin";
  const inviteUrl = inviteToken ? workspaceInviteUrl(inviteToken) : "";

  async function onSendInvite() {
    if (!wsSlug || !inviteEmails.trim()) {
      toast.error("请输入邮箱或用户名");
      return;
    }
    setInviteLoading(true);
    try {
      await inviteWorkspaceMembers(wsSlug, {
        emails: inviteEmails.trim(),
        role: inviteRole,
      });
      setInviteEmails("");
      await refresh();
      toast.success("邀请已发送");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "邀请失败");
    } finally {
      setInviteLoading(false);
    }
  }

  async function ensureInviteLink(role: string) {
    if (!wsSlug) return;
    try {
      let link = await getWorkspaceInviteLink(wsSlug);
      if (!link || link.role !== role) {
        link = await createWorkspaceInviteLink(wsSlug, role);
      }
      setInviteToken(link.token);
      setLinkRole(role as (typeof INVITE_ROLES)[number]["value"]);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "生成邀请链接失败");
    }
  }

  async function onCopyInviteLink() {
    if (!inviteUrl) {
      await ensureInviteLink(linkRole);
      return;
    }
    try {
      await navigator.clipboard.writeText(inviteUrl);
      toast.success("邀请链接已复制");
    } catch {
      toast.error("复制失败");
    }
  }

  if (!wsSlug) {
    return (
      <div className={settingsPageClass}>
        <EmptyState title="未选择工作区" description="请先在侧栏选择或创建工作区" />
      </div>
    );
  }

  return (
    <div className={settingsPageClass}>
      <WorkspaceSettingsTitle workspaceName={workspaceName} />

      <Card className="gap-6">
        <CardHeader>
          <h2 className="text-lg font-semibold text-foreground">Members and Roles</h2>
          <p className="text-sm text-muted-foreground">
            Invite members and manage their roles in this workspace.
          </p>
        </CardHeader>

        <CardContent className="flex flex-col gap-6">
          <div className="flex flex-col gap-4 lg:flex-row">
            <section className="flex-1 rounded-xl border border-border bg-muted/30 p-4 lg:w-3/4">
              <h3 className="text-base font-semibold text-foreground">Invite team members</h3>
              <p className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
                <i className="far fa-envelope" aria-hidden />
                <span>
                  {seatsAvailable} seat{seatsAvailable === 1 ? "" : "s"} available
                </span>
              </p>

                <div className="mt-4 flex flex-col gap-3 md:flex-row md:flex-wrap md:items-center md:justify-end">
                  <Input
                    className="min-w-0 flex-1 font-normal"
                    placeholder="joe@gmail.com, sara@gmail.com"
                    value={inviteEmails}
                    onChange={(e) => setInviteEmails(e.target.value)}
                  />
                  <InviteRoleMenu
                    label={inviteRoleLabel}
                    value={inviteRole}
                    onChange={setInviteRole}
                  />
                  <Button
                    type="button"
                    disabled={inviteLoading}
                    className="gap-2"
                    onClick={() => void onSendInvite()}
                  >
                    <i className="far fa-paper-plane" aria-hidden />
                    Send Invite
                  </Button>
                </div>

                <div className="mt-4 flex flex-col gap-2">
                  <div className="text-sm text-muted-foreground">Or share an invite link:</div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      readOnly
                      className="min-w-0 flex-1 font-mono text-xs"
                      placeholder="Generating invite URL..."
                      value={inviteUrl}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="shrink-0 gap-1.5"
                      onClick={() => void onCopyInviteLink()}
                    >
                      <i className="far fa-copy" aria-hidden />
                      Copy
                    </Button>
                    <InviteRoleMenu
                      label={linkRoleLabel}
                      value={linkRole}
                      onChange={(role) => {
                        setLinkRole(role);
                        setInviteToken(null);
                        void ensureInviteLink(role);
                      }}
                    />
                  </div>
                </div>
            </section>

            <aside className="flex w-full flex-col items-center gap-3 rounded-xl border border-border bg-muted/30 p-4 text-center lg:w-1/4">
              <span className="flex size-10 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                <i className="far fa-users" aria-hidden />
              </span>
              <p className="font-semibold text-foreground">Want to set roles beyond Admin?</p>
              <p className="text-sm text-muted-foreground">
                Upgrade to use Role-Based Access Control.{" "}
                <a
                  href="https://docs.roboflow.com/team-members/role-based-access-control"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary underline-offset-2 hover:underline"
                >
                  Learn more
                </a>
                .
              </p>
              <Button
                type="button"
                size="sm"
                className="gap-1.5"
                onClick={() => notifyComingSoon("升级套餐")}
              >
                <i className="far fa-arrow-up text-xs" aria-hidden />
                Upgrade
              </Button>
            </aside>
          </div>

          <section className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-foreground">
                Team Members with Access
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  className="h-9 rounded-lg border border-border bg-background px-2 text-sm"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as "name" | "role")}
                >
                  <option value="name">Sort by Name</option>
                  <option value="role">Sort by Role</option>
                </select>
                <select
                  className="h-9 rounded-lg border border-border bg-background px-2 text-sm"
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                >
                  <option value="">All roles</option>
                  <option value="Admin">Admin</option>
                  <option value="Member">Member</option>
                </select>
              </div>
            </div>

            {loading ? (
              <Skeleton className="h-32 w-full" />
            ) : sortedMembers.length === 0 ? (
              <EmptyState title="暂无成员" description="邀请同事加入此工作区" />
            ) : (
              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border bg-muted/40">
                    <tr>
                      <th className="px-4 py-2 font-medium text-foreground">Name</th>
                      <th className="px-4 py-2 font-medium text-foreground">Role</th>
                      <th className="w-10 px-2 py-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {sortedMembers.map((m) => (
                      <tr key={m.id} className="border-b border-border last:border-0">
                        <td className="px-4 py-3">
                          <span className="mr-2 font-medium text-primary">
                            {m.display_name || m.username}
                          </span>
                          <span className="text-muted-foreground">
                            {m.email ?? m.username}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-foreground">{displayRole(m.role)}</td>
                        <td className="px-2 py-3">
                          <button
                            type="button"
                            className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
                            aria-label="Member actions"
                            onClick={() => notifyComingSoon("成员操作菜单")}
                          >
                            <i className="fal fa-ellipsis-v" aria-hidden />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </CardContent>
      </Card>
    </div>
  );
}

function InviteRoleMenu({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: (typeof INVITE_ROLES)[number]["value"]) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" size="sm" className="min-w-[7rem] justify-between gap-2">
          <span className="truncate font-medium">{label}</span>
          <i className="far fa-chevron-down text-[10px] opacity-70" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-[8rem]">
        {INVITE_ROLES.map((r) => (
          <DropdownMenuItem
            key={r.value}
            className={cn(value === r.value && "bg-secondary")}
            onClick={() => onChange(r.value)}
          >
            {r.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
