import { useCallback, useEffect, useState, startTransition } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  getWorkspace,
  getWorkspaceTier,
  patchWorkspaceTier,
} from "@/api/workspaces";
import { getActiveWorkspaceId } from "@/components/shell/workspaceActiveStorage";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PlanTierSection } from "./PlanTierSection";
import { BillingSettingsSection } from "./BillingSettingsSection";
import { settingsPageClass } from "./planBillingConstants";

export function WorkspacePlanBillingTab() {
  const { t } = useTranslation("workspace");
  const wsSlug = getActiveWorkspaceId();
  const [planName, setPlanName] = useState("Public Plan");
  const [planTier, setPlanTier] = useState<"standard" | "business">("standard");
  const [selectedPack, setSelectedPack] = useState(0);

  const refresh = useCallback(async () => {
    if (!wsSlug) return;
    const [ws, tier] = await Promise.all([getWorkspace(wsSlug), getWorkspaceTier(wsSlug)]);
    _setWorkspaceName(ws.name);
    setPlanName(ws.plan ?? tier.plan_tier);
    setPlanTier(tier.plan_tier);
  }, [wsSlug]);

  useEffect(() => {
    if (!wsSlug) return;
    let cancelled = false;
    startTransition(() => {
      void refresh().catch(() => {
        if (!cancelled) {
          _setWorkspaceName(t("defaultWorkspaceName"));
          setPlanName("Public Plan");
        }
      });
    });
    return () => {
      cancelled = true;
    };
  }, [wsSlug, refresh, t]);

  async function onTogglePlan() {
    if (!wsSlug) return;
    const next = planTier === "business" ? "standard" : "business";
    try {
      const tier = await patchWorkspaceTier(wsSlug, next);
      setPlanTier(tier.plan_tier);
      setPlanName(tier.plan_tier);
      toast.success(t("switchedToPlan", { tier: tier.plan_tier }));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("switchPlanFailed"));
    }
  }

  if (!wsSlug) {
    return (
      <div className={settingsPageClass}>
        <EmptyState title={t("noWorkspaceSelected")} description={t("noWorkspaceSelectedDesc")} />
      </div>
    );
  }

  return (
    <div className={settingsPageClass}>
      <Card>
        <CardHeader>
          <h2 className="text-lg font-semibold text-foreground">{t("planBilling")}</h2>
          <p className="text-sm text-muted-foreground">{t("planBillingDesc")}</p>
        </CardHeader>

        <CardContent className="flex flex-col gap-8">
          <PlanTierSection
            planName={planName}
            planTier={planTier}
            selectedPack={selectedPack}
            onSelectPack={setSelectedPack}
            onChangePlan={onTogglePlan}
          />
          <BillingSettingsSection />
        </CardContent>
      </Card>
    </div>
  );
}
