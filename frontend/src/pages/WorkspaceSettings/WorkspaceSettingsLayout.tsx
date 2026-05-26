import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { listWorkspaces } from "@/api/workspaces";
import { getActiveWorkspaceId, setActiveWorkspaceId } from "@/components/shell/workspaceActiveStorage";
import type { WorkspaceSummary } from "@/types/workspace";
import { cn } from "@/lib/utils";
import { ShellSecondarySidebar } from "@/components/shell/ShellSecondarySidebar";
import { notifyComingSoon } from "@/lib/uiFeedback";

const workspaceSubLinks = [
  { label: "Plan & Billing", key: "plan" },
  { label: "Usage", key: "usage" },
  { label: "Team Members", path: "members" },
  { label: "API Keys", key: "api" },
  { label: "Third Party Keys", key: "thirdparty" },
  { label: "Project Settings", key: "project-settings" },
  { label: "Audit Logs", key: "audit-logs" },
  { label: "Trash", path: "trash" },
] as const;

const settingsNavHeadingClass =
  "mb-2 px-3 text-[0.6875rem] font-semibold uppercase tracking-widest text-muted-foreground";

function settingsNavClass(selected: boolean) {
  return cn(
    "block w-full rounded-full px-4 py-2 text-left text-sm shadow-none transition-[background-color,color] duration-200 outline-none focus-visible:bg-[var(--state-hover)]",
    selected
      ? "bg-secondary font-medium text-secondary-foreground"
      : "text-muted-foreground hover:bg-[var(--state-hover)] hover:text-foreground",
  );
}

export function WorkspaceSettingsLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const activeSlug = getActiveWorkspaceId();
  const [workspaces, setWorkspaces] = useState<WorkspaceSummary[]>([]);
  const isAccountPage = location.pathname.includes("/workspace-settings/account");

  useEffect(() => {
    let cancelled = false;
    void listWorkspaces()
      .then((list) => {
        if (!cancelled) setWorkspaces(list);
      })
      .catch(() => {
        if (!cancelled) setWorkspaces([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function openWorkspace(slug: string) {
    setActiveWorkspaceId(slug);
    void navigate("/workspace-settings/members");
  }

  return (
    <div
      id="content"
      className="grid h-full min-h-0 w-full flex-1 grid-cols-[16rem_1fr] bg-background"
    >
      <ShellSecondarySidebar>
      <aside className="flex min-h-0 flex-col overflow-y-auto border-r border-border bg-card p-4">
        <nav className="flex flex-col gap-6">
          <div className="flex flex-col gap-1">
            <h2 className={settingsNavHeadingClass}>User Account</h2>
            <NavLink
              to="/workspace-settings/account"
              className={({ isActive }) => settingsNavClass(isActive)}
            >
              Login &amp; Security
            </NavLink>
          </div>

          <div className="flex flex-col gap-1">
            <h2 className={settingsNavHeadingClass}>Workspace</h2>
            {workspaces.length === 0 ? (
              <p className="px-3 py-2 text-sm text-muted-foreground">暂无工作区</p>
            ) : (
              workspaces.map((ws) => {
                const selected = !isAccountPage && activeSlug === ws.slug;
                return (
                  <button
                    key={ws.id}
                    type="button"
                    className={settingsNavClass(selected)}
                    onClick={() => openWorkspace(ws.slug)}
                  >
                    <span className="block truncate">{ws.name}</span>
                  </button>
                );
              })
            )}
          </div>

          {activeSlug && !isAccountPage ? (
            <div className="flex flex-col gap-1 border-t border-border pt-4">
              {workspaceSubLinks.map((item) =>
                "path" in item ? (
                  <NavLink
                    key={item.label}
                    to={`/workspace-settings/${item.path}`}
                    className={({ isActive }) => cn(settingsNavClass(isActive), "pl-6")}
                  >
                    {item.label}
                  </NavLink>
                ) : (
                  <button
                    key={item.key}
                    type="button"
                    className={cn(settingsNavClass(false), "pl-6")}
                    onClick={() => notifyComingSoon(item.label)}
                  >
                    {item.label}
                  </button>
                ),
              )}
            </div>
          ) : null}
        </nav>
      </aside>
      </ShellSecondarySidebar>

      <main className="min-h-0 min-w-0 overflow-y-auto">
        <Outlet />
      </main>
    </div>
  );
}
