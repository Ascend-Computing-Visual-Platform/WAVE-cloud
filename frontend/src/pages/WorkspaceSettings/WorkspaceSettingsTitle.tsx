import type { ReactNode } from "react";
import { PageHeader } from "@/components/ui/PageHeader";

export function WorkspaceSettingsTitle({
  workspaceName,
  actions,
}: {
  workspaceName: string;
  actions?: ReactNode;
}) {
  return (
    <PageHeader
      title={`${workspaceName} Settings`}
      backTo="/workspaces"
      backLabel="返回工作区"
      titleSize="xl"
      actions={actions}
    />
  );
}
