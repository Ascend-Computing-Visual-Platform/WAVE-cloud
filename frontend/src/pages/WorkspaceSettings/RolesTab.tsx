import { useCallback, useEffect, useState, startTransition } from "react";
import { toast } from "sonner";
import { createCustomRole, listCustomRoles, type CustomRoleItem } from "@/api/roles";
import { getActiveWorkspaceId } from "@/components/shell/workspaceActiveStorage";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/Skeleton";
import { WorkspaceSettingsTitle } from "./WorkspaceSettingsTitle";

const settingsPageClass = "w-full p-6 pb-10 md:px-8";

export function WorkspaceRolesTab() {
  const wsSlug = getActiveWorkspaceId();
  const [roles, setRoles] = useState<CustomRoleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [creating, setCreating] = useState(false);

  const refresh = useCallback(async () => {
    if (!wsSlug) {
      setRoles([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      setRoles(await listCustomRoles(wsSlug));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "加载角色失败");
      setRoles([]);
    } finally {
      setLoading(false);
    }
  }, [wsSlug]);

  useEffect(() => {
    startTransition(() => {
      void refresh();
    });
  }, [refresh]);

  async function handleCreate() {
    if (!wsSlug || !name.trim()) return;
    setCreating(true);
    try {
      await createCustomRole(wsSlug, name.trim());
      setName("");
      toast.success("角色已创建");
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "创建失败");
    } finally {
      setCreating(false);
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
      <WorkspaceSettingsTitle workspaceName={wsSlug} />

      <Card className="gap-6">
        <CardHeader>
          <h2 className="text-lg font-semibold text-foreground">自定义角色</h2>
          <p className="text-sm text-muted-foreground">细粒度权限配置（工作区管理员可见）。</p>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          <div className="flex flex-wrap items-end gap-3">
            <Input
              className="min-w-[12rem] flex-1"
              placeholder="角色名称"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Button type="button" disabled={creating || !name.trim()} onClick={() => void handleCreate()}>
              创建角色
            </Button>
          </div>

          {loading ? (
            <Skeleton className="h-20 w-full" />
          ) : roles.length === 0 ? (
            <EmptyState title="暂无自定义角色" description="创建角色以分配给成员" />
          ) : (
            <ul className="divide-y divide-border rounded-lg border border-border">
              {roles.map((r) => (
                <li key={r.id} className="px-4 py-3">
                  <p className="font-medium text-foreground">{r.name}</p>
                  {r.description ? (
                    <p className="mt-1 text-sm text-muted-foreground">{r.description}</p>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
