import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { createInvite, listMembers, updateMemberRole } from "@/api/workspaces";
import type { WorkspaceMemberItem } from "@/types/workspace";

export function MembersTab() {
  const { slug = "" } = useParams<{ slug: string }>();
  const [members, setMembers] = useState<WorkspaceMemberItem[]>([]);
  const [inviteUrl, setInviteUrl] = useState<string | undefined>();
  const [error, setError] = useState<string | undefined>();

  const refresh = useCallback(async () => {
    if (!slug) return;
    try {
      setMembers(await listMembers(slug));
    } catch (e) {
      setError(e instanceof Error ? e.message : "加载失败");
    }
  }, [slug]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function onInvite() {
    if (!slug) return;
    try {
      const { token } = await createInvite(slug);
      setInviteUrl(`${window.location.origin}/workspaces/join/${token}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "邀请失败");
    }
  }

  return (
    <div>
      <div className="mb-4 flex gap-2">
        <button
          type="button"
          className="rounded-md bg-white/10 px-3 py-2 text-sm text-white"
          onClick={() => void onInvite()}
        >
          生成邀请链接
        </button>
      </div>
      {inviteUrl && (
        <p className="mb-4 break-all text-xs text-emerald-400">
          邀请链接（POST /api/workspaces/join/…）：{inviteUrl}
        </p>
      )}
      {error && <p className="mb-4 text-sm text-red-400">{error}</p>}
      <table className="w-full text-sm text-left">
        <thead className="text-zinc-400">
          <tr>
            <th className="py-2">用户</th>
            <th>角色</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {members.map((m) => (
            <tr key={m.user.id} className="border-t border-white/10">
              <td className="py-2 text-white">{m.user.display_name ?? m.user.username}</td>
              <td>
                <select
                  className="rounded bg-zinc-800 px-2 py-1 text-white"
                  value={m.role}
                  disabled={m.role === "owner"}
                  onChange={(e) => void updateMemberRole(slug, m.user.id, e.target.value).then(refresh)}
                >
                  <option value="admin">admin</option>
                  <option value="member">member</option>
                  <option value="viewer">viewer</option>
                  <option value="owner" disabled>
                    owner
                  </option>
                </select>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
