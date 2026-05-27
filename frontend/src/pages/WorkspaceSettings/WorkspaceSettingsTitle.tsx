import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { PageHeader } from "@/components/ui/PageHeader";

export function WorkspaceSettingsTitle({
  workspaceName,
  actions,
}: {
  workspaceName: string;
  actions?: ReactNode;
}) {
  const { t } = useTranslation("workspace");

  return (
    <PageHeader
      title={t("settingsTitle", { name: workspaceName })}
      backTo="/workspaces"
      backLabel={t("backToWorkspaces")}
      titleSize="xl"
      actions={actions}
    />
  );
}
