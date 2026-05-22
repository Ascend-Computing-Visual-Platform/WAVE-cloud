import { useEffect } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { RoboflowNav } from "@/components/shell/RoboflowNav";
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
  const location = useLocation();
  const mode = layoutMode(location.pathname);
  const fullscreen =
    mode === "home" || mode === "workflowEditor" || mode === "copilot";
  const workflowsList = mode === "workflowsList";
  const projectsPage = mode === "projects";
  const copilotPage = mode === "copilot";
  const settingsPage = location.pathname.startsWith("/workspace-settings");

  useEffect(() => {
    const s = connectSocket();
    return () => {
      if (s) disconnectSocket();
    };
  }, []);

  return (
    <div className="flex h-full min-h-0 flex-col bg-background md:flex-row">
      {mode !== "workflowEditor" && !copilotPage && <RoboflowNav />}
      <main
        className={
          fullscreen || projectsPage
            ? "relative isolate z-0 min-h-0 min-w-0 flex-1 overflow-hidden bg-background"
            : workflowsList || settingsPage
              ? "flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-background p-0"
              : "min-h-0 min-w-0 flex-1 overflow-auto bg-background p-4 md:p-6"
        }
      >
        <Outlet />
      </main>
    </div>
  );
}
