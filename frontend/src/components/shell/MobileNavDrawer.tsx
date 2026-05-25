import { useNavigate } from "react-router-dom";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { NavLogo } from "./NavLogo";
import { WorkspaceSwitcher } from "./WorkspaceSwitcher";
import { ShellNavLinks } from "./ShellNavLinks";
import { ActivityPanel } from "./ActivityPanel";
import { CreditsBar } from "./CreditsBar";
import { ThemeToggle } from "./ThemeToggle";
import { getSessionUsername } from "@/lib/sessionUser";
import { disconnectSocket } from "@/socket/socketClient";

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
    void navigate("/login", { replace: true });
    onClose();
  }

  return (
    <Sheet open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <SheetContent
        side="left"
        showCloseButton={false}
        className="w-[min(100%,280px)] border-r border-sidebar-border bg-sidebar p-0 text-sidebar-foreground md:hidden"
      >
        <div className="flex h-full flex-col justify-between gap-2 p-3 pb-4 pt-4">
          <div className="shell-nav-scroll flex min-h-0 flex-1 flex-col overflow-y-auto">
            <div className="mb-3 flex shrink-0 items-center justify-between px-1">
              <span className="text-sm font-medium text-foreground">菜单</span>
              <button
                type="button"
                className="flex size-10 items-center justify-center rounded-full text-muted-foreground hover:bg-[var(--state-hover)]"
                onClick={onClose}
                aria-label="关闭菜单"
              >
                <i className="far fa-times" />
              </button>
            </div>
            <NavLogo />
            <WorkspaceSwitcher />
            <nav className="mt-2 flex w-full flex-col gap-1 px-1">
              <ShellNavLinks />
            </nav>
          </div>
          <div className="flex shrink-0 flex-col gap-2">
            <ThemeToggle className="px-2" />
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
