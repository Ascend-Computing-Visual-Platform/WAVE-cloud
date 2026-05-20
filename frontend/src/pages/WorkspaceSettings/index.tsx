import { NavLink, Outlet, useParams } from "react-router-dom";

const tabCls = ({ isActive }: { isActive: boolean }) =>
  `rounded-md px-3 py-2 text-sm ${isActive ? "bg-white/10 text-white" : "text-zinc-400 hover:text-white"}`;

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
  );
}
