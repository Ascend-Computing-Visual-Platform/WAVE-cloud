import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { listWorkspaces } from "@/api/workspaces";
import { getActiveWorkspaceId, setActiveWorkspaceId } from "@/components/shell/workspaceActiveStorage";
import type { WorkspaceSummary } from "@/types/workspace";
import { cn } from "@/lib/utils";
import { ShellSecondarySidebar } from "@/components/shell/ShellSecondarySidebar";
import { notifyComingSoon } from "@/lib/uiFeedback";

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
  const { t } = useTranslation("workspace");
  const location = useLocation();
  const navigate = useNavigate();
  const activeSlug = getActiveWorkspaceId();
  const [workspaces, setWorkspaces] = useState<WorkspaceSummary[]>([]);
  const isAccountPage = location.pathname.includes("/workspace-settings/account");

  const workspaceSubLinks = [
    { labelKey: "planBilling", path: "plan" },
    { labelKey: "usage", path: "usage" },
    { labelKey: "teamMembers", path: "members" },
    { labelKey: "apiKeys", path: "api" },
    { labelKey: "thirdPartyKeys", path: "datasources" },
    { labelKey: "projectSettings", key: "project-settings" },
    { labelKey: "auditLogs", path: "audit-logs" },
    { labelKey: "trash", path: "trash" },
  ] as const;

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
            <h2 className={settingsNavHeadingClass}>{t("userAccount")}</h2>
            <NavLink
              to="/workspace-settings/account"
              className={({ isActive }) => settingsNavClass(isActive)}
            >
              {t("loginSecurity")}
            </NavLink>
          </div>

          <div className="flex flex-col gap-1">
            <h2 className={settingsNavHeadingClass}>{t("workspaceSection")}</h2>
            {workspaces.length === 0 ? (
              <p className="px-3 py-2 text-sm text-muted-foreground">{t("noWorkspaces")}</p>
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
              {workspaceSubLinks.map((item) => {
                const label = t(item.labelKey);
                return "path" in item ? (
                  <NavLink
                    key={item.labelKey}
                    to={`/workspace-settings/${item.path}`}
                    className={({ isActive }) => cn(settingsNavClass(isActive), "pl-6")}
                  >
                    {label}
                  </NavLink>
                ) : (
                  <button
                    key={item.key}
                    type="button"
                    className={cn(settingsNavClass(false), "pl-6")}
                    onClick={() => notifyComingSoon(label)}
                  >
                    {label}
                  </button>
                );
              })}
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
