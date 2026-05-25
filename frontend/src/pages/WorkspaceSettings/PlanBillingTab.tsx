import { useCallback, useEffect, useState, startTransition } from "react";
import { toast } from "sonner";
import {
  getWorkspace,
  getWorkspaceTier,
  patchWorkspaceTier,
  updateWorkspace,
} from "@/api/workspaces";
import { getActiveWorkspaceId } from "@/components/shell/workspaceActiveStorage";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/EmptyState";
import { WorkspaceSettingsTitle } from "./WorkspaceSettingsTitle";
import { PlanTierSection } from "./PlanTierSection";
import { BillingSettingsSection } from "./BillingSettingsSection";
import { settingsPageClass } from "./planBillingConstants";

export function WorkspacePlanBillingTab() {
  const wsSlug = getActiveWorkspaceId();
  const [workspaceName, setWorkspaceName] = useState("Workspace");
  const [planName, setPlanName] = useState("Public Plan");
  const [planTier, setPlanTier] = useState<"standard" | "business">("standard");
  const [selectedPack, setSelectedPack] = useState(0);

  const refresh = useCallback(async () => {
    if (!wsSlug) return;
    const [ws, tier] = await Promise.all([getWorkspace(wsSlug), getWorkspaceTier(wsSlug)]);
    setWorkspaceName(ws.name);
    setPlanName(ws.plan ?? tier.plan_tier);
    setPlanTier(tier.plan_tier);
  }, [wsSlug]);

  useEffect(() => {
    if (!wsSlug) return;
    let cancelled = false;
    startTransition(() => {
      void refresh().catch(() => {
        if (!cancelled) {
          setWorkspaceName("Workspace");
          setPlanName("Public Plan");
        }
      });
    });
    return () => {
      cancelled = true;
    };
  }, [wsSlug, refresh]);

  async function onRenameWorkspace() {
    if (!wsSlug) return;
    const next = window.prompt("新的工作区名称", workspaceName);
    if (!next?.trim()) return;
    try {
      const ws = await updateWorkspace(wsSlug, { display_name: next.trim() });
      setWorkspaceName(ws.name);
      toast.success("工作区已重命名");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "重命名失败");
    }
  }

  async function onTogglePlan() {
    if (!wsSlug) return;
    const next = planTier === "business" ? "standard" : "business";
    try {
      const tier = await patchWorkspaceTier(wsSlug, next);
      setPlanTier(tier.plan_tier);
      setPlanName(tier.plan_tier);
      toast.success(`已切换为 ${tier.plan_tier} 套餐`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "切换套餐失败");
    }
  }

  if (!wsSlug) {
    return (
      <div className={settingsPageClass}>
        <EmptyState title="未选择工作区" description="请先在侧栏选择或创建工作区" />
      </div>
    );
  }

  return (
    <div className={settingsPageClass}>
      <WorkspaceSettingsTitle
        workspaceName={workspaceName}
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-1.5"
            onClick={() => void onRenameWorkspace()}
          >
            <i className="far fa-edit text-xs" aria-hidden />
            Rename Workspace
          </Button>
        }
      />

      <Card className="gap-6">
        <CardHeader>
          <h2 className="text-lg font-semibold text-foreground">Plan &amp; Billing</h2>
          <p className="text-sm text-muted-foreground">
            Change your plan or manage your billing settings
          </p>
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
