import { useEffect, useState } from "react";
import { getWorkspace } from "@/api/workspaces";
import { getActiveWorkspaceId } from "@/components/shell/workspaceActiveStorage";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/EmptyState";
import { WorkspaceSettingsTitle } from "./WorkspaceSettingsTitle";

const settingsPageClass = "w-full p-6 pb-10 md:px-8";

export function WorkspaceTrashTab() {
  const wsSlug = getActiveWorkspaceId();
  const [workspaceName, setWorkspaceName] = useState("Workspace");
  const itemCount: number = 0;

  useEffect(() => {
    if (!wsSlug) return;
    let cancelled = false;
    void getWorkspace(wsSlug)
      .then((ws) => {
        if (!cancelled) setWorkspaceName(ws.name);
      })
      .catch(() => {
        if (!cancelled) setWorkspaceName("Workspace");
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
      <WorkspaceSettingsTitle workspaceName={workspaceName} />

      <Card>
        <CardContent className="flex flex-col gap-6">
          <header className="sticky top-0 z-10 -mx-6 border-b border-border bg-card px-6 py-3">
            <h2 className="text-lg font-semibold text-foreground">Trash</h2>
            <p className="text-xs text-muted-foreground">
              {itemCount === 0
                ? "No items in Trash"
                : `${itemCount} item${itemCount === 1 ? "" : "s"} in Trash`}
            </p>
          </header>

          <p className="max-w-2xl text-sm text-muted-foreground">
            Items moved to Trash are hidden from your workspace but kept for 30 days so you can
            recover them if needed. After 30 days they&apos;re permanently deleted and can&apos;t be
            restored. Storage charges continue while items are in Trash.
          </p>

          {itemCount === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-[var(--radius-lg)] border border-border bg-muted/40 py-16 text-center">
              <i className="far fa-trash-alt mb-3 text-3xl text-muted-foreground/50" aria-hidden />
              <p className="text-sm text-muted-foreground">Trash is empty</p>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
