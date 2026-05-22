import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";

export function WorkspaceSettingsTitle({
  workspaceName,
  actions,
}: {
  workspaceName: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon-sm" asChild>
          <Link to="/workspaces" aria-label="返回工作区">
            <i className="fa-regular fa-arrow-left" aria-hidden />
          </Link>
        </Button>
        <h1 className="text-xl font-semibold text-foreground">{workspaceName} Settings</h1>
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}
