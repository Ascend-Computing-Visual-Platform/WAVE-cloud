import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { DeployBatchPanel } from "./DeployBatchPanel";
import { DeployDedicatedPanel } from "./DeployDedicatedPanel";
import { DeployEdgePanel } from "./DeployEdgePanel";
import { DeployOverviewPanel } from "./DeployOverviewPanel";
import { DeploySegmentNav } from "./DeploySegmentNav";
import { ScrollAreaFill } from "@/components/ui/scroll-area";
import { parseDeployTab, type DeployTab } from "./deployConfig";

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

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      <ScrollAreaFill className="min-h-0 flex-1 bg-background">
        <div className="px-4 pb-8 pt-4 md:px-10 md:pt-6">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">{t("title")}</h1>
            <DeploySegmentNav active={tab} onChange={setTab} />
          </div>

          {tab === "overview" ? (
            <DeployOverviewPanel onNavigateTab={setTab} />
          ) : null}
          {tab === "dedicated" ? <DeployDedicatedPanel /> : null}
          {tab === "batch" ? <DeployBatchPanel /> : null}
          {tab === "edge" ? <DeployEdgePanel /> : null}
        </div>
      </ScrollAreaFill>
    </div>
  );
}
