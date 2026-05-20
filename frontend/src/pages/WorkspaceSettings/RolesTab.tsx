import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";

export function WorkspaceRolesTab() {
  return (
    <Card>
      <EmptyState title="自定义角色" description="细粒度权限（即将推出）" />
    </Card>
  );
}
