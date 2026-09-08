import { useTranslation } from "react-i18next";
import { UpgradeFeatureCard } from "./UpgradeFeatureCard";

export function DeployDedicatedPanel() {
  const { t } = useTranslation("deploy");
  return (
    <UpgradeFeatureCard
      icon="fa-server"
      title={t("overview.dedicatedTitle")}
      description={t("dedicated.description")}
      features={[t("dedicated.feature1"), t("dedicated.feature2")]}
      notice={t("dedicated.notice")}
    />
  );
}
