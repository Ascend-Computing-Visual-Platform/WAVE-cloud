import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { ScrollAreaFill } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { ShellNavLogo } from "./ShellNavLogo";
import { WorkspaceSwitcher } from "./WorkspaceSwitcher";
import { ShellNavLinks } from "./ShellNavLinks";
import { WorkspaceSettingsMobileSection } from "./WorkspaceSettingsMobileSection";
import { ActivityPanel } from "./ActivityPanel";
import { CreditsBar } from "./CreditsBar";
import { ThemeToggle } from "./ThemeToggle";
import { getSessionUsername } from "@/lib/sessionUser";
import { clearAuthSession } from "@/lib/authSession";

export function MobileNavDrawer({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation("nav");
  const { t: ta } = useTranslation("auth");
  const navigate = useNavigate();
  const username = getSessionUsername();

  function signOut() {
    clearAuthSession();
    void navigate("/login", { replace: true });
    onClose();
  }

  return (
    <Sheet open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <SheetContent
        side="left"
        variant="drawer"
        showCloseButton={false}
        aria-describedby={undefined}
        className="shell-mobile-drawer w-[min(100%,280px)] border-r border-sidebar-border bg-sidebar p-0 text-sidebar-foreground md:hidden"
      >
        <div className="flex h-full flex-col justify-between gap-2 p-3 pb-4 pt-4">
          <ScrollAreaFill className="shell-nav-scroll flex min-h-0 flex-1 flex-col">
            <div className="flex flex-col">
            <div className="mb-3 flex shrink-0 items-center justify-between px-1">
              <SheetTitle className="text-sm font-medium text-foreground">{t("menu")}</SheetTitle>
              <button
                type="button"
                className="flex size-10 items-center justify-center rounded-full text-muted-foreground hover:bg-[var(--state-hover)]"
                onClick={onClose}
                aria-label={t("closeMenu")}
              >
                <i className="far fa-times" />
              </button>
            </div>
            <ShellNavLogo inDrawer />
            <WorkspaceSwitcher />
            <nav className="mt-2 flex w-full flex-col gap-1 px-1">
              <ShellNavLinks includeWorkspaceSettings={false} />
              <WorkspaceSettingsMobileSection />
            </nav>
            </div>
          </ScrollAreaFill>
          <div className="flex shrink-0 flex-col gap-2">
            <ThemeToggle className="px-2" />
            <ActivityPanel />
            <div className="px-2">
              <p className="px-2 text-xs font-medium text-muted-foreground">{t("user")}</p>
              <p className="px-2 py-1 text-sm text-foreground">{username}</p>
              <Button variant="ghost" className="w-full justify-start" onClick={signOut}>
                <i className="far fa-right-from-bracket" />
                {ta("logout")}
              </Button>
            </div>
            <CreditsBar />
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
