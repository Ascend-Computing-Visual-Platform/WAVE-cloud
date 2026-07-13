import { useEffect } from "react";
import { AnimatePresence } from "framer-motion";
import { Outlet, useLocation } from "react-router-dom";
import { PageTransition } from "@/components/ui/motion";
import { ScrollAreaFill } from "@/components/ui/scroll-area";
import { ShellNav } from "@/components/shell/ShellNav";
import { UpgradePromptDialog } from "@/components/shell/UpgradePromptDialog";
import { connectSocket, disconnectSocket } from "@/socket/socketClient";
import {
  pathnameHasSecondarySidebar,
  useShellNavStore,
} from "@/stores/shellNavStore";

function layoutMode(
  pathname: string,
):
  | "home"
  | "workflowEditor"
  | "workflowsList"
  | "projects"
  | "copilot"
  | "agent"
  | "modelsList"
  | "deployList"
  | "visionEvents"
  | "marketplaceList"
  | "settings"
  | "default" {
  if (pathname.startsWith("/home")) return "home";
  if (/^\/workflows\/[^/]+/.test(pathname)) return "workflowEditor";
  if (pathname === "/workflows" || pathname === "/workflows/") return "workflowsList";
  if (pathname === "/projects" || pathname.startsWith("/projects/")) return "projects";
  if (pathname.startsWith("/models")) return "modelsList";
  if (pathname.startsWith("/deploy")) return "deployList";
  if (pathname.startsWith("/vision-events")) return "visionEvents";
  if (pathname.startsWith("/marketplace")) return "marketplaceList";
  if (pathname === "/copilot" || pathname.startsWith("/copilot")) return "copilot";
  if (pathname === "/agent" || pathname.startsWith("/agent")) return "agent";
  if (pathname.startsWith("/workspace-settings")) return "settings";
  return "default";
}

export function AppLayout() {
  const location = useLocation();
  const mode = layoutMode(location.pathname);
  const fullscreen =
    mode === "home" || mode === "workflowEditor" || mode === "copilot" || mode === "visionEvents" || mode === "agent";
  const workflowsList = mode === "workflowsList";
  const projectsPage = mode === "projects";
  const modelsList = mode === "modelsList";
  const deployList = mode === "deployList";
  const marketplacePage = mode === "marketplaceList";
  const copilotPage = mode === "copilot";
  const agentPage = mode === "agent";
  const pageTransitionEnabled = mode !== "workflowEditor" && !copilotPage && !agentPage;

  // Group all project sub-pages under one transition key so switching
  // tabs (upload → dataset → classes) does not remount the entire
  // ProjectLayout + sidebar with a fade animation.
  const transitionKey = mode === "projects" ? "projects" : location.pathname;

  const settingsPage = mode === "settings";
  const setAutoCollapsed = useShellNavStore((s) => s.setAutoCollapsed);
  const showShellNav = mode !== "workflowEditor" && !copilotPage && !agentPage;

  useEffect(() => {
    const s = connectSocket();
    return () => {
      if (s) disconnectSocket();
    };
  }, []);

  useEffect(() => {
    if (!showShellNav) {
      setAutoCollapsed(false);
      return;
    }
    setAutoCollapsed(pathnameHasSecondarySidebar(location.pathname));
  }, [location.pathname, showShellNav, setAutoCollapsed]);

  useEffect(() => {
    document.documentElement.classList.add("motion-route-enter");
    const frame = requestAnimationFrame(() => {
      document.documentElement.classList.remove("motion-route-enter");
    });
    return () => {
      cancelAnimationFrame(frame);
      document.documentElement.classList.remove("motion-route-enter");
    };
  }, [location.pathname, location.search, location.hash]);

  const mainClassName =
    fullscreen || projectsPage
      ? "relative isolate z-0 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-background"
      : workflowsList || settingsPage || modelsList || deployList || marketplacePage
        ? "flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-background p-0"
        : "flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-background";

  const defaultMainScroll = mode === "default";

  return (
    <div className="flex h-full min-h-0 flex-col bg-background md:flex-row">
      {mode !== "workflowEditor" && !copilotPage && !agentPage && <ShellNav />}
      <main className={mainClassName}>
        {defaultMainScroll ? (
          <ScrollAreaFill className="min-h-0 flex-1">
            <div className="p-4 md:p-6">
              <AnimatePresence mode="wait">
                <PageTransition
                  routeKey={transitionKey}
                  enabled={pageTransitionEnabled}
                >
                  <Outlet />
                </PageTransition>
              </AnimatePresence>
            </div>
          </ScrollAreaFill>
        ) : (
          <AnimatePresence mode="wait">
            <PageTransition
              routeKey={transitionKey}
              enabled={pageTransitionEnabled}
            >
              <Outlet />
            </PageTransition>
          </AnimatePresence>
        )}
      </main>
      <UpgradePromptDialog />
    </div>
  );
}
