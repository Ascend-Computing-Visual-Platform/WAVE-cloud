import { useEffect } from "react";
<<<<<<< Updated upstream
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { ConnectionBadge } from "@/components/ConnectionBadge";
import { RoboflowNav } from "@/components/shell/RoboflowNav";
import { connectSocket, disconnectSocket } from "@/socket/socketClient";

function layoutMode(pathname: string): "home" | "workflowEditor" | "workflowsList" | "default" {
  if (pathname.startsWith("/home")) return "home";
  if (/^\/workflows\/[^/]+/.test(pathname)) return "workflowEditor";
  if (pathname === "/workflows" || pathname === "/workflows/") return "workflowsList";
  return "default";
}

=======
import { Link, Outlet, useNavigate } from "react-router-dom";
import { Toaster } from "sonner";
import { ConnectionBadge } from "@/components/ConnectionBadge";
import { SidebarNav } from "@/components/SidebarNav";
import { WorkspaceSwitcher } from "@/components/WorkspaceSwitcher";
import { PRODUCT_NAME } from "@/brand";
import { connectSocket, disconnectSocket } from "@/socket/socketClient";

>>>>>>> Stashed changes
export function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const mode = layoutMode(location.pathname);
  const fullscreen = mode === "home" || mode === "workflowEditor";
  const workflowsList = mode === "workflowsList";

  useEffect(() => {
    connectSocket();
    return () => disconnectSocket();
  }, []);

  const username = localStorage.getItem("username") ?? "用户";

  return (
<<<<<<< Updated upstream
    <div className="flex h-full min-h-0 flex-col bg-white md:flex-row">
      {mode !== "workflowEditor" && <RoboflowNav />}
      <div className="relative z-0 flex min-h-0 min-w-0 flex-1 flex-col">
        {!fullscreen && (
          <header className="flex shrink-0 items-center justify-between gap-4 border-b border-gray-200 bg-white px-4 py-2.5 md:px-6">
            <ConnectionBadge />
            <div className="flex items-center gap-3">
              <span className="text-sm text-gray-600">{username}</span>
              <Link className="text-sm text-brand hover:underline" to="/workspaces">
                工作台
              </Link>
              <button
                type="button"
                className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50"
                onClick={() => {
                  localStorage.removeItem("access_token");
                  localStorage.removeItem("username");
                  disconnectSocket();
                  navigate("/login", { replace: true });
                }}
              >
                退出
              </button>
            </div>
          </header>
        )}
        <main
          className={
            fullscreen
              ? "relative isolate z-0 min-h-0 flex-1 overflow-hidden bg-white"
              : workflowsList
                ? "min-h-0 flex-1 overflow-hidden bg-white p-0"
                : "min-h-0 flex-1 overflow-auto bg-white p-4 md:p-6"
          }
        >
=======
    <div className="flex min-h-full bg-[var(--color-bg-sidebar)] text-[var(--color-text)]">
      <Toaster position="top-right" richColors closeButton />
      <aside className="flex w-64 shrink-0 flex-col border-r border-[var(--color-border)] bg-[var(--color-bg-sidebar)] p-4">
        <div className="mb-4">
          <div className="text-sm font-semibold tracking-wide text-[var(--color-brand)]">{PRODUCT_NAME}</div>
          <div className="mt-1 text-xs text-[var(--color-text-muted)]">计算机视觉平台</div>
        </div>
        <WorkspaceSwitcher />
        <div className="mt-4 flex-1 overflow-y-auto">
          <SidebarNav />
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-4 border-b border-[var(--color-border)] bg-[var(--color-bg-main)] px-6 py-3">
          <ConnectionBadge />
          <div className="flex items-center gap-3">
            <span className="text-sm text-[var(--color-text-muted)]">{username}</span>
            <Link
              className="text-sm text-[var(--color-brand)] hover:underline"
              to="/workspaces"
            >
              工作台
            </Link>
            <button
              type="button"
              className="rounded-[var(--radius-sm)] border border-[var(--color-border)] px-3 py-2 text-sm hover:bg-[var(--color-bg-muted)]"
              onClick={() => {
                localStorage.removeItem("access_token");
                localStorage.removeItem("username");
                disconnectSocket();
                navigate("/login", { replace: true });
              }}
            >
              退出
            </button>
          </div>
        </header>
        <main className="min-h-0 flex-1 overflow-auto bg-[var(--color-bg-main)] p-6">
>>>>>>> Stashed changes
          <Outlet />
        </main>
      </div>
    </div>
  );
}
