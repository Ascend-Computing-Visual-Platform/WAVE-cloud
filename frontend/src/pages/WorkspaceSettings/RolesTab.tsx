<<<<<<< Updated upstream
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";

export function WorkspaceRolesTab() {
  return (
    <Card>
      <EmptyState title="自定义角色" description="细粒度权限（即将推出）" />
    </Card>
=======
export function RolesTab() {
  return (
    <div>
      <h2 className="text-lg font-medium">自定义角色</h2>
      <p className="mt-2 text-sm text-[var(--color-text-muted)]">
        配置工作区级权限模板（API: /workspaces/:slug/roles）。
      </p>
    </div>
>>>>>>> Stashed changes
  );
}
