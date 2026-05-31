import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { PageHeader } from "@/components/ui/layout";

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
      backTo="/home"
      backLabel={t("backToHome")}
      titleSize="xl"
      actions={actions}
    />
  );
}
