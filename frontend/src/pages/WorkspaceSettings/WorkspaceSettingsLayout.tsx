import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { getWorkspace, type WorkspaceDetail } from "@/api/workspaces";
import { getActiveWorkspaceId } from "@/components/shell/workspaceActiveStorage";
import { cn } from "@/lib/utils";
import { notifyComingSoon } from "@/lib/uiFeedback";

function roleLabel(role?: string) {
  if (!role) return "Member";
  if (role === "owner" || role === "admin") return "Admin";
  return role.charAt(0).toUpperCase() + role.slice(1);
}

const workspaceSubLinks = [
  { label: "Plan & Billing", key: "plan" },
  { label: "Usage", key: "usage" },
  { label: "Team Members", to: "/workspace-settings/members" },
  { label: "API Keys", key: "api" },
  { label: "Third Party Keys", key: "thirdparty" },
  { label: "Project Settings", key: "project-settings" },
  { label: "Audit Logs", key: "audit-logs" },
  { label: "Trash", key: "trash" },
] as const;

export function WorkspaceSettingsLayout() {
  const wsSlug = getActiveWorkspaceId();
  const location = useLocation();
  const [workspace, setWorkspace] = useState<WorkspaceDetail | null>(null);

  useEffect(() => {
    if (!wsSlug) return;
    let cancelled = false;
    void getWorkspace(wsSlug)
      .then((ws) => {
        if (!cancelled) setWorkspace(ws);
      })
      .catch(() => {
        if (!cancelled) setWorkspace(null);
      });
    return () => {
      cancelled = true;
    };
  }, [wsSlug]);

  const wsName = wsSlug ? (workspace?.name ?? "Workspace") : "Workspace";

  return (
    <div id="content" className="flex min-h-0 flex-1 flex-col bg-background">
      <div className="flex min-h-0 flex-1">
        <aside className="settings-sidebar w-64 shrink-0 border-r border-border bg-card">
          <div className="p-4">
            <nav className="flex flex-col gap-6">
              <div className="flex flex-col gap-1">
                <h2 className="px-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                  User Account
                </h2>
                <button
                  type="button"
                  className="nav-link w-full rounded-lg px-3 py-2 text-left text-sm text-muted-foreground transition-colors hover:bg-[var(--state-hover)] hover:text-foreground"
                  onClick={() => notifyComingSoon("Login & Security")}
                >
                  Login & Security
                </button>
              </div>

              {wsSlug ? (
                <div className="flex flex-col gap-1">
                  <h2 className="px-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                    Workspace
                  </h2>
                  <div
                    className={cn(
                      "rounded-lg px-3 py-2 text-sm font-medium text-foreground",
                      location.pathname.includes("/workspace-settings/members")
                        ? "bg-secondary"
                        : "bg-transparent",
                    )}
                  >
                    <div>{wsName}</div>
                    <div
                      className="mt-1 text-xs font-normal text-muted-foreground"
                      title={`Authorization Role: ${roleLabel(workspace?.my_role)}`}
                    >
                      <i className="fas fa-user text-[10px]" aria-hidden /> Your role:{" "}
                      {roleLabel(workspace?.my_role)}
                    </div>
                  </div>
                  {workspaceSubLinks.map((item) =>
                    "to" in item ? (
                      <NavLink
                        key={item.label}
                        to={item.to}
                        className={({ isActive }) =>
                          cn(
                            "nav-link rounded-lg px-3 py-2 pl-6 text-sm transition-colors",
                            isActive
                              ? "bg-secondary font-medium text-foreground"
                              : "text-muted-foreground hover:bg-[var(--state-hover)] hover:text-foreground",
                          )
                        }
                      >
                        {item.label}
                      </NavLink>
                    ) : (
                      <button
                        key={item.key}
                        type="button"
                        className="nav-link w-full rounded-lg px-3 py-2 pl-6 text-left text-sm text-muted-foreground transition-colors hover:bg-[var(--state-hover)] hover:text-foreground"
                        onClick={() => notifyComingSoon(item.label)}
                      >
                        {item.label}
                      </button>
                    ),
                  )}
                </div>
              ) : null}
            </nav>
          </div>
        </aside>

        <div className="settingsContainer min-h-0 min-w-0 flex-1 overflow-y-auto">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
