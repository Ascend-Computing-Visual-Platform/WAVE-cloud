import { useEffect, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { DeployBatchPanel } from "./DeployBatchPanel";
import { DeployDedicatedPanel } from "./DeployDedicatedPanel";
import { DeployEdgePanel } from "./DeployEdgePanel";
import { DeployOverviewPanel } from "./DeployOverviewPanel";
import { PageContainer, PageHeader } from "@/components/ui/layout";
import { type LineTabItem } from "@/components/ui/line-tabs";
import { parseDeployTab, type DeployTab, DEPLOY_TABS } from "./deployConfig";

export function DeployPage() {
  const { t } = useTranslation("deploy");
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = parseDeployTab(searchParams.get("tab"));

  useEffect(() => {
    if (!searchParams.get("tab")) {
      setSearchParams({ tab: "overview" }, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  function setTab(next: DeployTab) {
    setSearchParams({ tab: next }, { replace: true });
  }

  const deployTabs: ReadonlyArray<LineTabItem<DeployTab>> = useMemo(
    () =>
      DEPLOY_TABS.map((dt) => ({
        id: dt.id,
        label: t(dt.labelKey),
        icon: dt.icon,
      })),
    [t],
  );

  return (
    <PageContainer>
      <PageHeader
        title={t("title")}
        description={t("subtitle")}
        tabs={deployTabs}
        activeTab={tab}
        onTabChange={(id) => setTab(id as DeployTab)}
      />
      {tab === "overview" ? <DeployOverviewPanel onNavigateTab={setTab} /> : null}
      {tab === "dedicated" ? <DeployDedicatedPanel /> : null}
      {tab === "batch" ? <DeployBatchPanel /> : null}
      {tab === "edge" ? <DeployEdgePanel /> : null}
    </PageContainer>
  );
}
