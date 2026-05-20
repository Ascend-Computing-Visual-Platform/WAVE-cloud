<<<<<<< Updated upstream
import { useCallback, useEffect, useState, startTransition } from "react";
import { toast } from "sonner";
import {
  inviteWorkspaceMember,
  listWorkspaceMembers,
  type WorkspaceMember,
} from "@/api/workspaces";
import { getActiveWorkspaceId } from "@/components/shell/WorkspaceSwitcher";
import { Btn } from "@/components/ui/Btn";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";

export function WorkspaceMembersTab() {
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [inviteName, setInviteName] = useState("");

  const wsId = getActiveWorkspaceId();

  const refresh = useCallback(async () => {
    if (!wsId) {
      setMembers([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      setMembers(await listWorkspaceMembers(wsId));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [wsId]);

  useEffect(() => {
    startTransition(() => {
      void refresh();
    });
  }, [refresh]);

  async function onInvite() {
    if (!wsId || !inviteName.trim()) return;
    try {
      await inviteWorkspaceMember(wsId, inviteName.trim());
      setInviteName("");
      await refresh();
      toast.success("已邀请成员");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "邀请失败");
    }
  }

  if (!wsId) {
    return (
      <Card>
        <EmptyState title="未选择工作区" description="请先在侧栏选择或创建工作区" />
      </Card>
    );
  }

  return (
    <Card className="p-4">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <input
          className="min-w-[200px] flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm"
          placeholder="用户名邀请"
          value={inviteName}
          onChange={(e) => setInviteName(e.target.value)}
        />
        <Btn onClick={() => void onInvite()}>邀请</Btn>
      </div>
      {loading ? (
        <Skeleton className="h-24" />
      ) : members.length === 0 ? (
        <EmptyState title="暂无成员" description="邀请同事加入此工作区" />
      ) : (
        <ul className="divide-y divide-gray-100">
          {members.map((m) => (
            <li key={m.id} className="flex items-center gap-3 py-3">
              <div className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-gray-200 text-sm font-medium text-gray-600">
                {m.avatar_url ? (
                  <img src={m.avatar_url} alt="" className="h-full w-full object-cover" />
                ) : (
                  m.display_name.slice(0, 1).toUpperCase()
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-gray-900">{m.display_name}</p>
                <p className="text-xs text-gray-500">@{m.username}</p>
              </div>
              <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
                {m.role}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
=======
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { listMembers } from "@/api/workspaces";
import type { WorkspaceMemberItem } from "@/types/workspace";

export function MembersTab() {
  const { slug = "" } = useParams<{ slug: string }>();
  const [members, setMembers] = useState<WorkspaceMemberItem[]>([]);

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    listMembers(slug)
      .then((data) => {
        if (!cancelled) setMembers(data);
      })
      .catch(() => {
        if (!cancelled) setMembers([]);
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  return (
    <div>
      <h2 className="text-lg font-medium">成员</h2>
      <ul className="mt-4 space-y-2">
        {members.map((m) => (
          <li
            key={m.user.id}
            className="flex justify-between rounded-[var(--radius-sm)] border px-3 py-2 text-sm"
          >
            <span>{m.user.display_name || m.user.username}</span>
            <span className="text-[var(--color-text-muted)]">{m.role}</span>
          </li>
        ))}
      </ul>
    </div>
>>>>>>> Stashed changes
  );
}
