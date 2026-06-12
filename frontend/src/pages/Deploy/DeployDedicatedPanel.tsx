import { useTranslation } from "react-i18next";
import { UpgradeFeatureCard } from "./UpgradeFeatureCard";

export function DeployDedicatedPanel() {
  const { t } = useTranslation("deploy");
  const { t: tw } = useTranslation("workflows");
  return (
    <UpgradeFeatureCard
      icon="fa-server"
      title={tw("tips.upgradeDedicatedDeploy")}
      description={t("dedicated.description")}
      features={[t("dedicated.feature1"), t("dedicated.feature2")]}
      notice={t("dedicated.notice")}
      primaryAction={{ label: t("dedicated.startTrial"), href: "/workspace-settings/plan" }}
      secondaryAction={{ label: t("dedicated.viewPricing"), href: "/workspace-settings/plan" }}
      tertiaryAction={{ label: t("contactSales") }}
    />
  );
}
