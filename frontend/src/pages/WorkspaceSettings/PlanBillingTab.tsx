import { useEffect, useState } from "react";
import { getWorkspace } from "@/api/workspaces";
import { getActiveWorkspaceId } from "@/components/shell/workspaceActiveStorage";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/EmptyState";
import { notifyComingSoon } from "@/lib/uiFeedback";
import { WorkspaceSettingsTitle } from "./WorkspaceSettingsTitle";
import { PlanTierSection } from "./PlanTierSection";
import { BillingSettingsSection } from "./BillingSettingsSection";
import { settingsPageClass } from "./planBillingConstants";

export function WorkspacePlanBillingTab() {
  const wsSlug = getActiveWorkspaceId();
  const [workspaceName, setWorkspaceName] = useState("Workspace");
  const [planName, setPlanName] = useState("Public Plan");
  const [selectedPack, setSelectedPack] = useState(0);

  useEffect(() => {
    if (!wsSlug) return;
    let cancelled = false;
    void getWorkspace(wsSlug)
      .then((ws) => {
        if (!cancelled) {
          setWorkspaceName(ws.name);
          setPlanName(ws.plan ?? "Public Plan");
        }
      })
      .catch(() => {
        if (!cancelled) {
          setWorkspaceName("Workspace");
          setPlanName("Public Plan");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [wsSlug]);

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
            onClick={() => notifyComingSoon("Rename Workspace")}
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
            selectedPack={selectedPack}
            onSelectPack={setSelectedPack}
          />
          <BillingSettingsSection />
        </CardContent>
      </Card>
    </div>
  );
}
