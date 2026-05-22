import { NavLink, Outlet } from "react-router-dom";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/ui/PageHeader";

const tabCls = ({ isActive }: { isActive: boolean }) =>
  `border-b-2 px-4 py-2 text-sm font-medium ${
    isActive
      ? "border-primary text-primary"
      : "border-transparent text-muted-foreground hover:text-foreground"
  }`;

export function WorkspaceSettingsPage() {
  return (
    <PageContainer>
      <PageHeader title="工作区设置" description="成员、团队与角色" />
      <div className="mb-6 flex gap-1 border-b border-border">
        <NavLink to="members" className={tabCls}>
          成员
        </NavLink>
        <NavLink to="teams" className={tabCls}>
          团队
        </NavLink>
        <NavLink to="roles" className={tabCls}>
          角色
        </NavLink>
      </div>
      <Outlet />
    </PageContainer>
  );
}
