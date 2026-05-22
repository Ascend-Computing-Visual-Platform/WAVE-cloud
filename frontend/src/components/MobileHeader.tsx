import { Link } from "react-router-dom";
import { ConnectionBadge } from "@/components/ConnectionBadge";

interface MobileHeaderProps {
  username: string;
  onMenuClick: () => void;
  onLogout: () => void;
}

/**
 * MobileHeader component - Compact header for mobile devices
 * Includes hamburger menu, connection badge, and logout button
 */
export function MobileHeader({ username, onMenuClick, onLogout }: MobileHeaderProps) {
  return (
    <header className="flex items-center justify-between gap-4 border-b border-white/10 bg-zinc-950/60 px-4 py-3 backdrop-blur md:justify-end md:px-6">
      {/* Hamburger menu button - only visible on mobile */}
      <button
        type="button"
        className="touch-target flex h-10 w-10 items-center justify-center rounded-md hover:bg-background/10 md:hidden"
        onClick={onMenuClick}
        aria-label="Open navigation menu"
      >
        <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
        </svg>
      </button>

      {/* Connection badge - visible on all screen sizes */}
      <div className="flex-1 md:flex-initial">
        <ConnectionBadge />
      </div>

      {/* User info and logout - hidden on small mobile, visible on md and up */}
      <div className="hidden items-center gap-3 md:flex">
        <span className="text-sm text-zinc-300">{username}</span>
        <Link className="text-sm text-zinc-300 hover:text-white" to="/datasets">
          进入工作台
        </Link>
        <button
          type="button"
          className="touch-target rounded-md bg-background/10 px-3 py-2 text-sm text-white ring-1 ring-white/15 hover:bg-background/15"
          onClick={onLogout}
        >
          退出
        </button>
      </div>

      {/* Mobile user menu - simple logout button on mobile */}
      <div className="flex items-center gap-2 md:hidden">
        <button
          type="button"
          className="touch-target h-10 w-10 rounded-md bg-background/10 text-sm text-white hover:bg-background/15"
          onClick={onLogout}
          title="Logout"
        >
          <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
          </svg>
        </button>
      </div>
    </header>
  );
}
