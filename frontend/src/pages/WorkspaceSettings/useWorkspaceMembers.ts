import { useCallback, useEffect, useMemo, useState, startTransition } from "react";
import { toast } from "sonner";
import {
  createWorkspaceInviteLink,
  fetchWorkspaceMembers,
  getWorkspace,
  getWorkspaceInviteLink,
  inviteWorkspaceMembers,
  removeWorkspaceMember,
  updateWorkspaceMemberRole,
  workspaceInviteUrl,
  type WorkspaceMember,
} from "@/api/workspaces";
import { getActiveWorkspaceId } from "@/components/shell/workspaceActiveStorage";
import { displayMemberRole, type InviteRole } from "./membersConstants";

export function useWorkspaceMembers() {
  const wsSlug = getActiveWorkspaceId();
  const [workspaceName, setWorkspaceName] = useState("Workspace");
  const [workspaceDescription, setWorkspaceDescription] = useState<string | null>(null);
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [seatsAvailable, setSeatsAvailable] = useState(0);
  const [loading, setLoading] = useState(true);
  const [inviteEmails, setInviteEmails] = useState("");
  const [inviteRole, setInviteRole] = useState<InviteRole>("admin");
  const [linkRole, setLinkRole] = useState<InviteRole>("admin");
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
      setWorkspaceDescription(ws.description ?? null);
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
      list = list.filter((m) => displayMemberRole(m.role) === roleFilter);
    }
    list.sort((a, b) => {
      if (sortBy === "role") {
        return displayMemberRole(a.role).localeCompare(displayMemberRole(b.role));
      }
      const an = a.display_name || a.username;
      const bn = b.display_name || b.username;
      return an.localeCompare(bn);
    });
    return list;
  }, [members, sortBy, roleFilter]);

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
      setLinkRole(role as InviteRole);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "生成邀请链接失败");
    }
  }

  function onLinkRoleChange(role: InviteRole) {
    setLinkRole(role);
    setInviteToken(null);
    void ensureInviteLink(role);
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

  return {
    wsSlug,
    workspaceName,
    workspaceDescription,
    seatsAvailable,
    loading,
    inviteEmails,
    setInviteEmails,
    inviteRole,
    setInviteRole,
    linkRole,
    setLinkRole,
    inviteLoading,
    inviteUrl,
    sortBy,
    setSortBy,
    roleFilter,
    setRoleFilter,
    sortedMembers,
    onSendInvite,
    onLinkRoleChange,
    onCopyInviteLink,
    refresh,
    onChangeMemberRole: async (userId: number, newRole: string) => {
      if (!wsSlug) return;
      await updateWorkspaceMemberRole(wsSlug, userId, newRole);
      await refresh();
      toast.success("角色已更新");
    },
    onRemoveMember: async (userId: number) => {
      if (!wsSlug) return;
      await removeWorkspaceMember(wsSlug, userId);
      await refresh();
      toast.success("成员已移除");
    },
  };
}
