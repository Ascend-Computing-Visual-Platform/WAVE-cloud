import { Dialog, DialogPanel } from "@headlessui/react";
import { Link, useNavigate } from "react-router-dom";
import { NavLogo } from "./NavLogo";
import { WorkspaceSwitcher } from "./WorkspaceSwitcher";
import { NavLinkItem } from "./NavLinkItem";
import { NavDropdown } from "./NavDropdown";
import { ActivityPanel } from "./ActivityPanel";
import { CreditsBar } from "./CreditsBar";
import { disconnectSocket } from "@/socket/socketClient";

const modelsItems = [
  { to: "/models", label: "模型文件", icon: "fa-cube" },
  { to: "/train/repos", label: "训练仓库", icon: "fa-folder" },
  { to: "/train", label: "训练", icon: "fa-fire" },
];
const deployItems = [
  { to: "/deploy", label: "部署", icon: "fa-server" },
  { to: "/jobs", label: "任务", icon: "fa-list-check" },
];
const settingsItems = [
  { to: "/workspaces", label: "套餐与账单", icon: "fa-credit-card" },
  { to: "/workspaces", label: "额度使用", icon: "fa-coins" },
  { to: "/workspace-settings/roles", label: "审计日志", icon: "fa-clipboard-list" },
  { to: "/workspace-settings/members", label: "团队成员", icon: "fa-users" },
  { to: "/deploy", label: "API 密钥", icon: "fa-key" },
  { to: "/datasets", label: "回收站", icon: "fa-trash-alt" },
];

export function MobileNavDrawer({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const username = localStorage.getItem("username") ?? "用户";

  function signOut() {
    localStorage.removeItem("access_token");
    localStorage.removeItem("username");
    disconnectSocket();
    navigate("/login", { replace: true });
    onClose();
  }

  return (
    <Dialog open={open} onClose={onClose} className="relative z-50 md:hidden">
      <div className="fixed inset-0 bg-black/50" aria-hidden="true" />
      <div className="fixed inset-y-0 right-0 flex w-full max-w-xs">
        <DialogPanel className="shell-nav flex h-full w-full min-h-0 flex-col shadow-xl">
          <div className="flex h-full flex-col justify-between gap-1.5 p-3 pb-2 pt-4">
            <div className="flex min-h-0 flex-col">
              <div className="mb-2 flex shrink-0 items-center justify-between md:hidden">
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
              <div className="min-h-0 flex-1 overflow-y-auto">
                <NavLogo />
                <div className="flex w-full flex-col items-center gap-1">
                  <WorkspaceSwitcher />
                  <nav className="mt-1 flex w-full flex-col gap-1 px-2">
                    <NavLinkItem to="/home" label="首页" icon="fa-home" end />
                    <NavLinkItem to="/projects" label="项目" icon="fa-inbox" />
                    <NavLinkItem to="/workflows" label="工作流" icon="fa-network-wired" />
                    <NavDropdown label="模型" icon="fa-chart-network" menuTitle="模型" items={modelsItems} />
                    <NavDropdown label="部署" icon="fa-server" menuTitle="部署" items={deployItems} />
                    <NavLinkItem to="/train/monitor" label="视觉事件" icon="fa-chart-column" />
                    <NavLinkItem to="/universe" label="探索" icon="fa-planet-ringed" />
                    <div className="pb-1 pl-2 pt-2 text-xs font-medium uppercase text-gray-500">
                      工作区设置
                    </div>
                    {settingsItems.map((item) => (
                      <Link
                        key={`${item.to}-${item.label}`}
                        to={item.to}
                        className="navLink mobile no-arrow flex flex-row items-center gap-2 rounded bg-transparent p-2 pl-3 transition duration-200 hover:bg-gray-200/10"
                        onClick={onClose}
                      >
                        <i className={`far ${item.icon} fa-fw linkIcon`} aria-hidden />
                        <span className="linkText pt-0.5 text-sm">{item.label}</span>
                      </Link>
                    ))}
                  </nav>
                </div>
              </div>
            </div>
            <div className="flex shrink-0 flex-col items-center gap-2">
              <ActivityPanel />
              <div className="w-full md:hidden">
                <div className="pb-1 pl-2 pt-2 text-xs font-medium uppercase text-gray-500">
                  用户
                </div>
                <p className="px-3 py-1 text-sm text-white">{username}</p>
                <button
                  type="button"
                  className="navLink mobile no-arrow flex w-full flex-row items-center gap-2 rounded bg-transparent p-2 pl-3 text-sm transition duration-200 hover:bg-gray-200/10"
                  onClick={signOut}
                >
                  <i className="far fa-right-from-bracket fa-fw linkIcon" />
                  <span className="linkText">退出登录</span>
                </button>
              </div>
              <CreditsBar />
            </div>
          </div>
        </DialogPanel>
      </div>
    </Dialog>
  );
}
