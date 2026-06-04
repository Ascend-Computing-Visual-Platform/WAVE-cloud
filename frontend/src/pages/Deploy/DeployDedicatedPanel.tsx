import { useTranslation } from "react-i18next";
import { UpgradeFeatureCard } from "./UpgradeFeatureCard";

export function DeployDedicatedPanel() {
  const { t } = useTranslation("workflows");
  return (
    <UpgradeFeatureCard
      icon="fa-server"
      title={t("tips.upgradeDedicatedDeploy")}
      description="在专用云基础设施上运行你的模型："
      features={[
        "为高吞吐量工作负载提供全托管云机器",
        "专属于你的计算资源分配",
      ]}
      notice="专属部署可在 Premium 试用版中使用，免费试用 14 天。"
      primaryAction={{ label: "开始 14 天试用", href: "/workspace-settings/plan" }}
      secondaryAction={{ label: "查看定价", href: "/workspace-settings/plan" }}
      tertiaryAction={{ label: "联系销售" }}
    />
  );
}
