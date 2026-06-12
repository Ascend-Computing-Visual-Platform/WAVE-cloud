import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { getWorkspace } from "@/api/workspaces";
import { getActiveWorkspaceId } from "@/components/shell/workspaceActiveStorage";
import { EmptyState } from "@/components/ui/empty-state";
import { WorkspaceSettingsTitle } from "./WorkspaceSettingsTitle";

const settingsPageClass = "w-full p-6 pb-10 md:px-8";

type SoonPageKey = "usage" | "auditLogs" | "apiKeys" | "thirdPartyKeys";

const PAGE_I18N: Record<SoonPageKey, { titleKey: string; descKey: string }> = {
  usage: { titleKey: "usage", descKey: "comingSoonDesc" },
  auditLogs: { titleKey: "auditLogs", descKey: "comingSoonDesc" },
  apiKeys: { titleKey: "apiKeys", descKey: "comingSoonDesc" },
  thirdPartyKeys: { titleKey: "thirdPartyKeys", descKey: "comingSoonDesc" },
};

export function WorkspaceSettingsSoonTab({ pageKey }: { pageKey: SoonPageKey }) {
  const { t } = useTranslation("workspace");
  const wsSlug = getActiveWorkspaceId();
  const [workspaceName, setWorkspaceName] = useState(t("defaultWorkspaceName"));
  const { titleKey, descKey } = PAGE_I18N[pageKey];

  useEffect(() => {
    if (!wsSlug) return;
    let cancelled = false;
    void getWorkspace(wsSlug)
      .then((ws) => {
        if (!cancelled) setWorkspaceName(ws.name);
      })
      .catch(() => {
        if (!cancelled) setWorkspaceName(t("defaultWorkspaceName"));
      });
    return () => {
      cancelled = true;
    };
  }, [wsSlug, t]);

  if (!wsSlug) {
    return (
      <div className={settingsPageClass}>
        <EmptyState title={t("noWorkspaceSelected")} description={t("noWorkspaceSelectedDesc")} />
      </div>
    );
  }

  return (
    <div className={settingsPageClass}>
      <WorkspaceSettingsTitle workspaceName={workspaceName} />
      <EmptyState title={t(titleKey)} description={t(descKey)} />
    </div>
  );
}
