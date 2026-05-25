import { useCallback, useEffect, useState, startTransition } from "react";
import { toast } from "sonner";
import {
  getWorkspace,
  listWorkspaceTrash,
  restoreTrashItem,
  type TrashItem,
} from "@/api/workspaces";
import { getActiveWorkspaceId } from "@/components/shell/workspaceActiveStorage";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { WorkspaceSettingsTitle } from "./WorkspaceSettingsTitle";

const settingsPageClass = "w-full p-6 pb-10 md:px-8";

export function WorkspaceTrashTab() {
  const wsSlug = getActiveWorkspaceId();
  const [workspaceName, setWorkspaceName] = useState("Workspace");
  const [items, setItems] = useState<TrashItem[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!wsSlug) {
      setItems([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await listWorkspaceTrash(wsSlug);
      setItems(data.items);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "加载回收站失败");
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [wsSlug]);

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

  useEffect(() => {
    startTransition(() => {
      void refresh();
    });
  }, [refresh]);

  async function onRestore(item: TrashItem) {
    if (!wsSlug) return;
    try {
      await restoreTrashItem(wsSlug, item.type, item.id);
      toast.success("已恢复");
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "恢复失败");
    }
  }

  const itemCount = items.length;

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
            restored.
          </p>

          {loading ? (
            <Skeleton className="h-24 w-full" />
          ) : itemCount === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-[var(--radius-lg)] border border-border bg-muted/40 py-16 text-center">
              <i className="far fa-trash-alt mb-3 text-3xl text-muted-foreground/50" aria-hidden />
              <p className="text-sm text-muted-foreground">Trash is empty</p>
            </div>
          ) : (
            <ul className="divide-y divide-border rounded-lg border border-border">
              {items.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
                >
                  <div>
                    <p className="font-medium text-foreground">{item.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {item.type} · {item.deleted_at ? new Date(item.deleted_at).toLocaleString() : ""}
                    </p>
                  </div>
                  <Button type="button" variant="outline" size="sm" onClick={() => void onRestore(item)}>
                    恢复
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
