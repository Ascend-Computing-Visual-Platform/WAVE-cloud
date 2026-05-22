import { useEffect, useState } from "react";
import { Link, Outlet, useNavigate } from "react-router-dom";
import { MobileDrawer } from "@/components/MobileDrawer";
import { MobileHeader } from "@/components/MobileHeader";
import { ResponsiveNav } from "@/components/ResponsiveNav";
import { useIsMobile } from "@/hooks/useMediaQuery";
import { connectSocket, disconnectSocket } from "@/socket/socketClient";

export function AppLayout() {
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    connectSocket();
    return () => disconnectSocket();
  }, []);

  const handleLogout = () => {
    localStorage.removeItem("access_token");
    localStorage.removeItem("username");
    disconnectSocket();
    navigate("/login", { replace: true });
  };

  const username = localStorage.getItem("username") ?? "用户";

  return (
    <div className="flex min-h-full bg-zinc-950 text-zinc-50">
      {/* Desktop Sidebar - hidden on mobile */}
      <aside className="hidden w-64 shrink-0 border-r border-white/10 bg-zinc-950/80 p-4 md:block">
        <div className="mb-6">
          <div className="text-sm font-semibold tracking-wide text-white">EdgeDistillDet</div>
          <div className="mt-1 text-xs text-zinc-400">表现与交互层</div>
        </div>
        <ResponsiveNav />
      </aside>

      {/* Mobile Drawer - only visible on mobile */}
      <MobileDrawer isOpen={drawerOpen} onClose={() => setDrawerOpen(false)}>
        <div className="mb-6 border-b border-white/10 pb-4 p-4">
          <div className="text-sm font-semibold tracking-wide text-white">EdgeDistillDet</div>
          <div className="mt-1 text-xs text-zinc-400">表现与交互层</div>
        </div>
        <ResponsiveNav compact onNavigate={() => setDrawerOpen(false)} />
        {/* Mobile user info and logout in drawer */}
        <div className="absolute bottom-0 left-0 right-0 border-t border-white/10 p-4">
          <div className="mb-3 text-sm text-zinc-300">{username}</div>
          <Link className="mb-3 block text-sm text-zinc-300 hover:text-white" to="/datasets" onClick={() => setDrawerOpen(false)}>
            进入工作台
          </Link>
          <button
            type="button"
            className="w-full rounded-md bg-white/10 px-3 py-2 text-sm text-white ring-1 ring-white/15 hover:bg-white/15"
            onClick={() => {
              handleLogout();
              setDrawerOpen(false);
            }}
          >
            退出
          </button>
        </div>
      </MobileDrawer>

      {/* Main content area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Header */}
        {isMobile && <MobileHeader username={username} onMenuClick={() => setDrawerOpen(true)} onLogout={handleLogout} />}

        {/* Desktop Header - only visible on desktop */}
        {!isMobile && (
          <header className="flex items-center justify-between gap-4 border-b border-white/10 bg-zinc-950/60 px-6 py-3 backdrop-blur">
            <div className="flex items-center gap-3">
              {/* Connection badge - not shown in desktop header as it's in mobile header */}
            </div>
            <div className="flex items-center gap-3">
              <span className="text-sm text-zinc-300">{username}</span>
              <Link className="text-sm text-zinc-300 hover:text-white" to="/datasets">
                进入工作台
              </Link>
              <button
                type="button"
                className="touch-target rounded-md bg-white/10 px-3 py-2 text-sm text-white ring-1 ring-white/15 hover:bg-white/15"
                onClick={handleLogout}
              >
                退出
              </button>
            </div>
          </header>
        )}

        {/* Page content */}
        <main className="min-h-0 flex-1 overflow-auto p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
