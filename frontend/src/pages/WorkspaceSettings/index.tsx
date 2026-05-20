<<<<<<< Updated upstream
import { NavLink, Outlet } from "react-router-dom";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/ui/PageHeader";

const tabCls = ({ isActive }: { isActive: boolean }) =>
  `border-b-2 px-4 py-2 text-sm font-medium ${
    isActive
      ? "border-brand text-brand"
      : "border-transparent text-gray-500 hover:text-gray-800"
  }`;

export function WorkspaceSettingsPage() {
  return (
    <PageContainer>
      <PageHeader title="工作区设置" description="成员、团队与角色" />
      <div className="mb-6 flex gap-1 border-b border-gray-200">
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
=======
import { NavLink, Outlet, useParams } from "react-router-dom";

const tabCls = ({ isActive }: { isActive: boolean }) =>
  `rounded-[var(--radius-sm)] px-3 py-2 text-sm ${
    isActive
      ? "bg-[var(--color-brand-muted)] font-medium text-[var(--color-brand)]"
      : "text-[var(--color-text-muted)] hover:bg-[var(--color-bg-muted)]"
  }`;

export function WorkspaceSettingsPage() {
  const { slug = "" } = useParams<{ slug: string }>();
  const base = `/workspaces/${slug}/settings`;

  return (
    <div className="flex gap-8">
      <nav className="flex w-40 shrink-0 flex-col gap-1">
        <NavLink className={tabCls} to={`${base}/members`} end>
          成员
        </NavLink>
        <NavLink className={tabCls} to={`${base}/teams`}>
          团队
        </NavLink>
        <NavLink className={tabCls} to={`${base}/roles`}>
          自定义角色
        </NavLink>
        <NavLink className={tabCls} to={`/workspaces/${slug}/projects`}>
          ← 项目
        </NavLink>
      </nav>
      <div className="min-w-0 flex-1">
        <Outlet />
      </div>
    </div>
>>>>>>> Stashed changes
  );
}
