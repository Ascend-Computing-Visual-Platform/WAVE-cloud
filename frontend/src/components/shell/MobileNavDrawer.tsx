import { useNavigate } from "react-router-dom";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { NavLogo } from "./NavLogo";
import { WorkspaceSwitcher } from "./WorkspaceSwitcher";
import { NavLinkItem } from "./NavLinkItem";
import { NavDropdown } from "./NavDropdown";
import { ActivityPanel } from "./ActivityPanel";
import { CreditsBar } from "./CreditsBar";
import { ThemeToggle } from "./ThemeToggle";
import { getSessionUsername } from "@/lib/sessionUser";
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
  const username = getSessionUsername();

  function signOut() {
    localStorage.removeItem("access_token");
    localStorage.removeItem("username");
    disconnectSocket();
    navigate("/login", { replace: true });
    onClose();
  }

  return (
    <Sheet open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <SheetContent
        side="left"
        showCloseButton={false}
        className="shell-nav w-[min(100%,280px)] border-r border-sidebar-border bg-sidebar p-0 text-sidebar-foreground md:hidden"
      >
        <div className="flex h-full flex-col justify-between gap-2 p-3 pb-4 pt-4">
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="mb-3 flex shrink-0 items-center justify-between px-1">
              <span className="text-sm font-medium text-foreground">菜单</span>
              <button
                type="button"
                className="flex h-10 w-10 items-center justify-center rounded-full text-muted-foreground hover:bg-[var(--state-hover)]"
                onClick={onClose}
                aria-label="关闭菜单"
              >
                <i className="far fa-times" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              <NavLogo />
              <div className="flex w-full flex-col gap-1">
                <WorkspaceSwitcher />
                <nav className="mt-2 flex w-full flex-col gap-1 px-1">
                  <NavLinkItem to="/home" label="首页" icon="fa-home" end />
                  <NavLinkItem to="/projects" label="项目" icon="fa-inbox" />
                  <NavLinkItem to="/workflows" label="工作流" icon="fa-network-wired" />
                  <NavDropdown label="模型" icon="fa-chart-network" menuTitle="模型" items={modelsItems} />
                  <NavDropdown label="部署" icon="fa-server" menuTitle="部署" items={deployItems} />
                  <NavLinkItem to="/train/monitor" label="视觉事件" icon="fa-chart-column" />
                  <NavLinkItem to="/universe" label="探索" icon="fa-planet-ringed" />
                  <p className="px-4 pt-3 text-xs font-medium text-muted-foreground">
                    工作区设置
                  </p>
                  {settingsItems.map((item) => (
                    <NavLinkItem
                      key={`${item.to}-${item.label}`}
                      to={item.to}
                      label={item.label}
                      icon={item.icon}
                    />
                  ))}
                </nav>
              </div>
            </div>
          </div>
          <div className="flex shrink-0 flex-col gap-2">
            <div className="px-2">
              <ThemeToggle />
            </div>
            <ActivityPanel />
            <div className="px-2">
              <p className="px-2 text-xs font-medium text-muted-foreground">用户</p>
              <p className="px-2 py-1 text-sm text-foreground">{username}</p>
              <Button variant="ghost" className="w-full justify-start" onClick={signOut}>
                <i className="far fa-right-from-bracket" />
                退出登录
              </Button>
            </div>
            <CreditsBar />
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
