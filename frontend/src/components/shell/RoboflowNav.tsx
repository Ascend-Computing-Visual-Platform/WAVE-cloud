import { useState } from "react";
import { Link } from "react-router-dom";
import { PRODUCT_NAME } from "@/brand";
import { NavLogo } from "./NavLogo";
import { WorkspaceSwitcher } from "./WorkspaceSwitcher";
import { NavLinkItem } from "./NavLinkItem";
import { NavDropdown } from "./NavDropdown";
import { ActivityPanel } from "./ActivityPanel";
import { AccountMenu } from "./AccountMenu";
import { CreditsBar } from "./CreditsBar";
import { MobileNavDrawer } from "./MobileNavDrawer";

const modelsItems = [
  { to: "/models", label: "模型" },
  { to: "/train/repos", label: "训练仓库" },
];
const deployItems = [
  { to: "/deploy", label: "部署" },
  { to: "/jobs", label: "任务" },
];
const settingsItems = [
  { to: "/workspaces", label: "工作区管理" },
  { to: "/workspace-settings/members", label: "成员" },
  { to: "/workspace-settings/teams", label: "团队" },
  { to: "/workspace-settings/roles", label: "角色" },
  { to: "/datasets", label: "数据集" },
  { to: "/copilot", label: "AI 助手" },
  { to: "/editor", label: "图编辑器" },
];

export function RoboflowNav() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="shell-nav relative z-40 flex w-full shrink-0 flex-col md:h-full md:min-h-0 md:w-[220px]">
      <header className="shell-nav flex h-14 shrink-0 items-center justify-between border-b border-gray-700 px-3 md:hidden">
        <Link to="/home" className="text-sm font-semibold text-white">
          {PRODUCT_NAME}
        </Link>
        <div className="flex items-center gap-1">
          <ActivityPanel compact />
          <button
            type="button"
            className="flex h-8 w-8 items-center justify-center rounded text-gray-200 hover:bg-nav-item-hover"
            aria-label="打开菜单"
            onClick={() => setMobileOpen(true)}
          >
            <i className="far fa-bars" />
          </button>
        </div>
      </header>

      <aside className="shell-nav hidden h-full min-h-0 w-[220px] shrink-0 flex-col border-r border-gray-700 md:flex">
        <div className="flex h-full min-h-0 flex-col justify-between gap-1.5 pb-2 pt-4">
          <div className="flex min-h-0 flex-col overflow-y-auto">
            <NavLogo />
            <WorkspaceSwitcher />
            <nav className="flex flex-col gap-0.5 px-2 py-2">
              <NavLinkItem to="/home" label="首页" icon="fa-home" end />
              <NavLinkItem to="/projects" label="项目" icon="fa-inbox" />
              <NavLinkItem to="/workflows" label="工作流" icon="fa-network-wired" />
              <NavDropdown label="模型" icon="fa-diagram-project" items={modelsItems} />
              <NavDropdown label="部署" icon="fa-server" items={deployItems} />
              <NavLinkItem to="/train/monitor" label="视觉事件" icon="fa-chart-column" />
              <NavLinkItem to="/universe" label="探索" icon="fa-globe" />
              <NavDropdown label="设置" icon="fa-gear" items={settingsItems} />
            </nav>
          </div>
          <div className="flex shrink-0 flex-col gap-2 px-2">
            <ActivityPanel />
            <AccountMenu />
            <CreditsBar />
          </div>
        </div>
      </aside>

      <MobileNavDrawer open={mobileOpen} onClose={() => setMobileOpen(false)} />
    </div>
  );
}
