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
  { to: "/models", label: "模型文件", icon: "fa-cube" },
  { to: "/train/repos", label: "训练仓库", icon: "fa-folder" },
  { to: "/train", label: "训练", icon: "fa-fire" },
];
const deployItems = [
  { to: "/deploy", label: "部署", icon: "fa-server" },
  { to: "/jobs", label: "任务与迁移", icon: "fa-list-check" },
];
const settingsItems = [
  { to: "/workspaces", label: "套餐与账单", icon: "fa-credit-card" },
  { to: "/workspaces", label: "额度使用", icon: "fa-coins" },
  { to: "/workspace-settings/roles", label: "审计日志", icon: "fa-clipboard-list" },
  { to: "/workspace-settings/members", label: "团队成员", icon: "fa-users" },
  { to: "/deploy", label: "API 密钥", icon: "fa-key" },
  { to: "/datasets", label: "回收站", icon: "fa-trash-alt" },
];

function SidebarNavLinks() {
  return (
    <>
      <NavLinkItem to="/home" label="首页" icon="fa-home" end />
      <NavLinkItem to="/projects" label="项目" icon="fa-inbox" />
      <NavLinkItem to="/workflows" label="工作流" icon="fa-network-wired" />
      <NavDropdown label="模型" icon="fa-chart-network" menuTitle="模型" items={modelsItems} />
      <NavDropdown label="部署" icon="fa-server" menuTitle="部署" items={deployItems} />
      <NavLinkItem to="/train/monitor" label="视觉事件" icon="fa-chart-column" />
      <NavLinkItem to="/universe" label="探索" icon="fa-planet-ringed" bottom />
      <NavDropdown
        label="设置"
        icon="fa-gear"
        menuTitle="工作区设置"
        items={settingsItems}
      />
    </>
  );
}

export function RoboflowNav() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="shell-nav relative z-40 flex w-full shrink-0 flex-col md:h-full md:min-h-0 md:w-[240px]">
      <header className="shell-nav flex h-14 shrink-0 items-center justify-between border-b border-sidebar-border px-3 md:hidden">
        <Link to="/home" className="text-sm font-medium text-foreground">
          {PRODUCT_NAME}
        </Link>
        <div className="flex items-center gap-1">
          <ActivityPanel compact />
          <button
            type="button"
            className="flex h-10 w-10 items-center justify-center rounded-full text-muted-foreground hover:bg-[var(--state-hover)]"
            aria-label="打开菜单"
            onClick={() => setMobileOpen(true)}
          >
            <i className="far fa-bars" />
          </button>
        </div>
      </header>

      <aside className="shell-nav hidden h-full min-h-0 w-[240px] shrink-0 flex-col border-r border-sidebar-border md:flex">
        <div className="flex h-full flex-col justify-between gap-1.5 md:px-0 md:pb-2 md:pt-4">
          <div className="flex min-h-0 flex-col">
            <NavLogo />
            <div className="flex w-full flex-col items-center gap-1">
              <WorkspaceSwitcher />
              <nav className="flex w-full flex-col gap-1 px-2">
                <SidebarNavLinks />
              </nav>
            </div>
          </div>
          <div className="flex shrink-0 flex-col items-center gap-2 px-2">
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
