import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { NavLink, Outlet, useLocation, Link } from "react-router-dom";
import { getActiveWorkspaceId, subscribeActiveWorkspaceId } from "@/components/shell/workspaceActiveStorage";
import { WORKSPACE_SETTINGS_SIDEBAR_LINKS } from "@/components/shell/shellNavConfig";
import { cn } from "@/lib/utils";
import { ScrollAreaFill } from "@/components/ui/scroll-area";

const settingsNavHeadingClass =
  "px-3 text-[0.6875rem] font-semibold uppercase tracking-widest text-muted-foreground";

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
  const [, forceUpdate] = useState(0);
  const activeSlug = getActiveWorkspaceId();

  useEffect(() => {
    return subscribeActiveWorkspaceId(() => forceUpdate((n) => n + 1));
  }, []);

  const currentTabLabel = useMemo(() => {
    const path = location.pathname.replace("/workspace-settings/", "");
    const link = WORKSPACE_SETTINGS_SIDEBAR_LINKS.find((l) => l.path === path);
    return link ? t(link.workspaceLabelKey) : "";
  }, [location.pathname, t]);

  const currentTabDesc = useMemo(() => {
    const path = location.pathname.replace("/workspace-settings/", "");
    const descKey = ({
      plan: "planBillingDesc",
      usage: "usageDesc",
      "audit-logs": "auditLogsDesc",
      logs: "logsDesc",
      storage: "storageDesc",
      members: "membersDesc",
      api: "apiKeysDesc",
      datasources: "datasourcesDesc",
      trash: "trashDesc",
      teams: "teamsDesc",
      roles: "rolesDesc",
      account: "accountDesc",
    } as Record<string, string>)[path];
    return descKey ? t(descKey) : "";
  }, [location.pathname, t]);

  return (
    <div className="grid h-full min-h-0 w-full flex-1 grid-cols-[16rem_1fr] overflow-hidden bg-background">
      <ScrollAreaFill className="h-full min-h-0 bg-[var(--surface-container-low)] p-4">
        <nav className="flex flex-col gap-6">
          <div className="flex flex-col gap-1">
            <h2 className={settingsNavHeadingClass}>{t("workspaceSection")}</h2>
          </div>

          {activeSlug ? (
            <div className="flex flex-col gap-1">
              {WORKSPACE_SETTINGS_SIDEBAR_LINKS.map((item) => (
                <NavLink
                  key={item.path}
                  to={item.to}
                  className={({ isActive }) => settingsNavClass(isActive)}
                >
                  {t(item.workspaceLabelKey)}
                </NavLink>
              ))}
            </div>
          ) : (
            <p className="px-3 py-2 text-sm text-muted-foreground">{t("noWorkspaceSelected")}</p>
          )}
        </nav>
      </ScrollAreaFill>

      <ScrollAreaFill className="h-full min-h-0 min-w-0 bg-background">
        <main className="mx-auto min-h-full max-w-[900px]" key={activeSlug}>
          {currentTabLabel && (
            <div className="px-4 pt-6 md:px-8">
              <div className="flex items-center gap-3 pb-6">
                <Link to="/home" className="flex size-10 items-center justify-center rounded-full transition-colors hover:bg-[var(--state-hover)] text-muted-foreground hover:text-foreground" aria-label={t("backToHome")}>
                  <i className="far fa-arrow-left text-lg" aria-hidden />
                </Link>
                <div>
                  <h1 className="text-2xl font-semibold tracking-tight text-foreground">{currentTabLabel}</h1>
                  <p className="mt-1 text-sm text-muted-foreground">{currentTabDesc}</p>
                </div>
              </div>
            </div>
          )}
          <Outlet />
        </main>
      </ScrollAreaFill>
    </div>
  );
}
