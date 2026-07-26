import { useTranslation } from "react-i18next";
import { getActiveWorkspaceId } from "@/components/shell/workspaceActiveStorage";
import { EmptyState } from "@/components/ui/empty-state";
import { settingsPageClass } from "./planBillingConstants";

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
  const { titleKey, descKey } = PAGE_I18N[pageKey];

  if (!wsSlug) {
    return (
      <div className={settingsPageClass}>
        <EmptyState title={t("noWorkspaceSelected")} description={t("noWorkspaceSelectedDesc")} />
      </div>
    );
  }

  return (
    <div className={settingsPageClass}>
      <EmptyState title={t(titleKey)} description={t(descKey)} />
    </div>
  );
}
