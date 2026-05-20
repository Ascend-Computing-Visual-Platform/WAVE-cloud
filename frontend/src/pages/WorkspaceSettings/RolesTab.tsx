import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { api, unwrapApi } from "@/api/client";
import type { CustomRoleItem } from "@/types/workspace";

export function RolesTab() {
  const { slug = "" } = useParams<{ slug: string }>();
  const [roles, setRoles] = useState<CustomRoleItem[]>([]);
  const [name, setName] = useState("");

  const refresh = useCallback(async () => {
    if (!slug) return;
    setRoles(await unwrapApi(api.get(`/workspaces/${slug}/roles`)));
  }, [slug]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function onCreate() {
    if (!slug || !name.trim()) return;
    await unwrapApi(api.post(`/workspaces/${slug}/roles`, { name: name.trim() }));
    setName("");
    await refresh();
  }

  return (
    <div>
      <p className="mb-4 text-sm text-zinc-400">Enterprise 自定义角色（JSON 权限字典）</p>
      <div className="mb-4 flex gap-2">
        <input
          className="rounded-md border border-white/10 bg-zinc-900 px-3 py-2 text-sm text-white"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="角色名称"
        />
        <button type="button" className="rounded-md bg-white/10 px-3 py-2 text-sm text-white" onClick={() => void onCreate()}>
          创建
        </button>
      </div>
      <ul className="space-y-2 text-sm text-zinc-200">
        {roles.map((r) => (
          <li key={r.id} className="rounded border border-white/10 p-3">
            <div className="font-medium text-white">{r.name}</div>
            {r.description && <div className="text-zinc-400">{r.description}</div>}
          </li>
        ))}
      </ul>
    </div>
  );
}
