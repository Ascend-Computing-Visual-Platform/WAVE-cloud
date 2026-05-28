import { useCallback, useEffect, useState, startTransition } from "react";
import { useTranslation } from "react-i18next";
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
  const { t } = useTranslation("workspace");
  const { t: tc } = useTranslation("common");
  const wsSlug = getActiveWorkspaceId();
  const [workspaceName, setWorkspaceName] = useState(t("defaultWorkspaceName"));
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
      toast.error(e instanceof Error ? e.message : t("loadTrashFailed"));
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [wsSlug, t]);

  useEffect(() => {
    if (!wsSlug) return;
    let cancelled = false;
    void getWorkspace(wsSlug)
      .then((ws) => {
        if (!cancelled) setWorkspaceName(ws.name);
      })
      .catch(() => {
        if (!cancelled) setWorkspaceName(t("defaultWorkspaceName"));
      });
    return () => {
      cancelled = true;
    };
  }, [wsSlug, t]);

  useEffect(() => {
    startTransition(() => {
      void refresh();
    });
  }, [refresh]);

  async function onRestore(item: TrashItem) {
    if (!wsSlug) return;
    try {
      await restoreTrashItem(wsSlug, item.type, item.id);
      toast.success(t("restored"));
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("restoreFailed"));
    }
  }

  const itemCount = items.length;

  if (!wsSlug) {
    return (
      <div className={settingsPageClass}>
        <EmptyState title={t("noWorkspaceSelected")} description={t("noWorkspaceSelectedDesc")} />
      </div>
    );
  }

  return (
    <div className={settingsPageClass}>
      <WorkspaceSettingsTitle workspaceName={workspaceName} />

      <Card>
        <CardContent className="flex flex-col gap-6">
          <header className="sticky top-0 z-10 -mx-6 border-b border-border bg-card px-6 py-3">
            <h2 className="text-lg font-semibold text-foreground">{t("trashTitle")}</h2>
            <p className="text-xs text-muted-foreground">
              {itemCount === 0
                ? t("trashEmptyCount")
                : t("trashItemCount", { count: itemCount })}
            </p>
          </header>

          <p className="max-w-2xl text-sm text-muted-foreground">{t("trashDesc")}</p>

          {loading ? (
            <Skeleton className="h-24 w-full" />
          ) : itemCount === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-[var(--radius-lg)] border border-border bg-muted/40 py-16 text-center">
              <i className="far fa-trash-alt mb-3 text-3xl text-muted-foreground/50" aria-hidden />
              <p className="text-sm text-muted-foreground">{t("trashIsEmpty")}</p>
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
                      {item.type === "project"
                        ? t("trashTypeProject")
                        : item.type === "workflow"
                          ? t("trashTypeWorkflow")
                          : item.type}
                      {" · "}
                      {item.deleted_at ? new Date(item.deleted_at).toLocaleString() : ""}
                    </p>
                  </div>
                  <Button type="button" variant="outline" size="sm" onClick={() => void onRestore(item)}>
                    {tc("restore")}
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
