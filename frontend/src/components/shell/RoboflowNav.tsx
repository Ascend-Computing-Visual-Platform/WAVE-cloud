import { useState } from "react";
import { Link } from "react-router-dom";
import { PRODUCT_NAME } from "@/brand";
import { NavLogo } from "./NavLogo";
import { WorkspaceSwitcher } from "./WorkspaceSwitcher";
import { ShellNavLinks } from "./ShellNavLinks";
import { ActivityPanel } from "./ActivityPanel";
import { AccountMenu } from "./AccountMenu";
import { CreditsBar } from "./CreditsBar";
import { MobileNavDrawer } from "./MobileNavDrawer";

export function RoboflowNav() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="shell-nav relative z-40 flex w-full shrink-0 flex-col bg-sidebar text-sidebar-foreground md:h-full md:min-h-0 md:w-[240px]">
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-sidebar-border px-3 md:hidden">
        <Link to="/home" className="text-sm font-medium text-foreground">
          {PRODUCT_NAME}
        </Link>
        <div className="flex items-center gap-1">
          <ActivityPanel compact />
          <button
            type="button"
            className="flex size-10 items-center justify-center rounded-full text-muted-foreground hover:bg-[var(--state-hover)]"
            aria-label="打开菜单"
            onClick={() => setMobileOpen(true)}
          >
            <i className="far fa-bars" />
          </button>
        </div>
      </header>

      <aside className="hidden h-full min-h-0 w-[240px] shrink-0 flex-col justify-between gap-1.5 border-r border-sidebar-border pb-2 pt-4 md:flex">
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <NavLogo />
          <WorkspaceSwitcher />
          <nav className="shell-nav-scroll mt-1 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-2">
            <ShellNavLinks />
          </nav>
        </div>
        <div className="flex shrink-0 flex-col items-center gap-2 px-2">
          <ActivityPanel />
          <AccountMenu />
          <CreditsBar />
        </div>
      </aside>

      <MobileNavDrawer open={mobileOpen} onClose={() => setMobileOpen(false)} />
    </div>
  );
}
