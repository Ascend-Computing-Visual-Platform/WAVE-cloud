import { useEffect } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { ConnectionBadge } from "@/components/ConnectionBadge";
import { RoboflowNav } from "@/components/shell/RoboflowNav";
import { ThemeToggle } from "@/components/shell/ThemeToggle";
import { getSessionUsername } from "@/lib/sessionUser";
import { connectSocket, disconnectSocket } from "@/socket/socketClient";

function layoutMode(
  pathname: string,
): "home" | "workflowEditor" | "workflowsList" | "projects" | "copilot" | "default" {
  if (pathname.startsWith("/home")) return "home";
  if (/^\/workflows\/[^/]+/.test(pathname)) return "workflowEditor";
  if (pathname === "/workflows" || pathname === "/workflows/") return "workflowsList";
  if (pathname === "/projects" || pathname.startsWith("/projects")) return "projects";
  if (pathname === "/copilot" || pathname.startsWith("/copilot")) return "copilot";
  return "default";
}

export function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const mode = layoutMode(location.pathname);
  const fullscreen =
    mode === "home" || mode === "workflowEditor" || mode === "copilot";
  const workflowsList = mode === "workflowsList";
  const projectsPage = mode === "projects";
  const copilotPage = mode === "copilot";

  useEffect(() => {
    const s = connectSocket();
    return () => {
      if (s) disconnectSocket();
    };
  }, []);

  const username = getSessionUsername();

  return (
    <div className="flex h-full min-h-0 flex-col bg-background md:flex-row">
      {mode !== "workflowEditor" && !copilotPage && <RoboflowNav />}
      <div className="relative z-0 flex min-h-0 min-w-0 flex-1 flex-col">
        {!fullscreen && !projectsPage && !copilotPage && (
          <header className="flex shrink-0 items-center justify-between gap-4 border-b border-border bg-background px-4 py-2.5 md:px-6">
            <ConnectionBadge />
            <div className="flex items-center gap-3">
              <ThemeToggle compact className="hidden sm:flex" />
              <span className="text-sm text-muted-foreground">{username}</span>
              <Link className="text-sm text-primary hover:underline" to="/workspaces">
                工作台
              </Link>
              <button
                type="button"
                className="rounded-lg border border-border px-3 py-1.5 text-sm text-foreground hover:bg-muted/50"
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
            fullscreen || projectsPage
              ? "relative isolate z-0 min-h-0 flex-1 overflow-hidden bg-background"
              : workflowsList
                ? "min-h-0 flex-1 overflow-hidden bg-background p-0"
                : "min-h-0 flex-1 overflow-auto bg-background p-4 md:p-6"
          }
        >
          <Outlet />
        </main>
      </div>
    </div>
  );
}
