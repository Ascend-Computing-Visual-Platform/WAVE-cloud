import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/Skeleton";
import { WorkspaceSettingsTitle } from "./WorkspaceSettingsTitle";
import { useWorkspaceTeams } from "./useWorkspaceTeams";

const settingsPageClass = "w-full p-6 pb-10 md:px-8";

export function WorkspaceTeamsTab() {
  const { wsSlug, teams, loading, error, onCreateTeam } = useWorkspaceTeams();
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);

  async function handleCreate() {
    const name = newName.trim();
    if (!name) return;
    setCreating(true);
    try {
      await onCreateTeam(name);
      setNewName("");
      toast.success("团队已创建");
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
          <h2 className="text-lg font-semibold text-foreground">团队</h2>
          <p className="text-sm text-muted-foreground">按团队组织成员并管理项目权限。</p>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          <div className="flex flex-wrap items-end gap-3">
            <Input
              className="min-w-[12rem] flex-1"
              placeholder="新团队名称"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
            <Button type="button" disabled={creating || !newName.trim()} onClick={() => void handleCreate()}>
              创建团队
            </Button>
          </div>

          {error ? <p className="text-sm text-destructive">{error}</p> : null}

          {loading ? (
            <div className="space-y-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : teams.length === 0 ? (
            <EmptyState title="暂无团队" description="创建第一个团队以管理成员与项目权限" />
          ) : (
            <ul className="divide-y divide-border rounded-lg border border-border">
              {teams.map((t) => (
                <li key={String(t.id)}>
                  <Link
                    to={`/workspace-settings/teams/${t.slug}`}
                    className="flex items-center justify-between px-4 py-3 text-sm hover:bg-[var(--state-hover)]"
                  >
                    <span className="font-medium text-foreground">{t.name}</span>
                    <i className="far fa-chevron-right text-muted-foreground" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
