<<<<<<< Updated upstream
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";

export function WorkspaceTeamsTab() {
  return (
    <Card>
      <EmptyState title="团队" description="按团队组织成员（即将推出）" />
    </Card>
=======
export function TeamsTab() {
  return (
    <div>
      <h2 className="text-lg font-medium">团队</h2>
      <p className="mt-2 text-sm text-[var(--color-text-muted)]">
        在工作区设置中管理团队与项目权限（API: /workspaces/:slug/teams）。
      </p>
    </div>
>>>>>>> Stashed changes
  );
}
