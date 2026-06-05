import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { PRODUCT_NAME } from "@/brand";
import { useShellNavStore } from "@/stores/shellNavStore";
import { ShellNavLogo } from "./ShellNavLogo";
import { WorkspaceSwitcher } from "./WorkspaceSwitcher";
import { ShellNavLinks } from "./ShellNavLinks";
import { ActivityPanel } from "./ActivityPanel";
import { AccountMenu } from "./AccountMenu";
import { CreditsBar } from "./CreditsBar";
import { MobileNavDrawer } from "./MobileNavDrawer";
import { ShellNavCollapseToggle, ShellNavCollapsedProvider, ShellNavTooltipProvider } from "./ShellNavRailUi";

export function ShellNav() {
  const { t } = useTranslation("nav");
  const [mobileOpen, setMobileOpen] = useState(false);
  const collapsed = useShellNavStore((s) => s.collapsed);

  return (
    <ShellNavTooltipProvider>
      <ShellNavCollapsedProvider collapsed={collapsed}>
      <div
        className="shell-nav relative z-40 flex w-full shrink-0 flex-col overflow-hidden bg-sidebar text-sidebar-foreground md:h-full md:min-h-0"
        data-collapsed={collapsed ? "true" : "false"}
      >
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-sidebar-border px-3 md:hidden">
          <Link to="/home" className="text-sm font-medium text-foreground">
            {PRODUCT_NAME}
          </Link>
          <div className="flex items-center gap-1">
            <ActivityPanel compact />
            <button
              type="button"
              className="flex size-10 items-center justify-center rounded-full text-muted-foreground hover:bg-[var(--state-hover)]"
              aria-label={t("openMenu")}
              onClick={() => setMobileOpen(true)}
            >
              <i className="far fa-bars" />
            </button>
          </div>
        </header>

        <aside className="shell-nav-panel hidden h-full min-h-0 w-full shrink-0 flex-col justify-between border-r border-sidebar-border md:flex">
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden md:gap-1.5 md:pb-2 md:pt-4">
            <div className="shell-nav-header flex w-full min-w-0 flex-none flex-col overflow-hidden border-b border-sidebar-border">
              <div className="logo-container flex w-full items-center border-sidebar-border">
                <ShellNavLogo />
                <ShellNavCollapseToggle className="shell-nav-collapse-toggle ml-auto shrink-0" />
              </div>
              <div className="shell-nav-rail-group shell-workspace-group">
                <WorkspaceSwitcher />
              </div>
            </div>

            <div className="shell-nav-scroll mt-1 min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
              <nav className="shell-nav-rail-group flex flex-col px-1.5">
                <ShellNavLinks />
              </nav>
            </div>
          </div>

          <div className="shell-nav-bottom flex shrink-0 flex-col md:gap-2 md:pb-2">
            <ActivityPanel />
            <AccountMenu />
            <CreditsBar />
          </div>
        </aside>

        <MobileNavDrawer open={mobileOpen} onClose={() => setMobileOpen(false)} />
      </div>
      </ShellNavCollapsedProvider>
    </ShellNavTooltipProvider>
  );
}
