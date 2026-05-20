import { Dialog, DialogPanel } from "@headlessui/react";
import { NavLogo } from "./NavLogo";
import { WorkspaceSwitcher } from "./WorkspaceSwitcher";
import { NavLinkItem } from "./NavLinkItem";
import { NavDropdown } from "./NavDropdown";
import { ActivityPanel } from "./ActivityPanel";
import { AccountMenu } from "./AccountMenu";
import { CreditsBar } from "./CreditsBar";

const modelsItems = [
  { to: "/models", label: "模型" },
  { to: "/train/repos", label: "训练仓库" },
];
const deployItems = [
  { to: "/deploy", label: "部署" },
  { to: "/jobs", label: "任务" },
];
const settingsItems = [
  { to: "/workspaces", label: "工作区" },
  { to: "/workspace-settings/members", label: "成员" },
  { to: "/workspace-settings/teams", label: "团队" },
  { to: "/workspace-settings/roles", label: "角色" },
  { to: "/datasets", label: "数据集" },
  { to: "/copilot", label: "AI 助手" },
  { to: "/editor", label: "图编辑器" },
];

export function MobileNavDrawer({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  return (
    <Dialog open={open} onClose={onClose} className="relative z-50 md:hidden">
      <div className="fixed inset-0 bg-black/50" aria-hidden="true" />
      <div className="fixed inset-y-0 right-0 flex w-full max-w-xs">
        <DialogPanel className="shell-nav flex h-full w-full min-h-0 flex-col p-3 shadow-xl">
          <div className="mb-2 flex shrink-0 items-center justify-between">
            <span className="text-sm font-medium text-white">菜单</span>
            <button
              type="button"
              className="flex h-8 w-8 items-center justify-center rounded text-gray-300 hover:bg-nav-item-hover"
              onClick={onClose}
              aria-label="关闭菜单"
            >
              <i className="far fa-times" />
            </button>
          </div>
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 overflow-y-auto">
              <NavLogo />
              <WorkspaceSwitcher />
              <nav className="mt-2 flex flex-col gap-0.5">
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
            <div className="mt-auto shrink-0 flex flex-col gap-2 border-t border-gray-700 pt-3">
              <ActivityPanel />
              <AccountMenu />
              <CreditsBar />
            </div>
          </div>
        </DialogPanel>
      </div>
    </Dialog>
  );
}
