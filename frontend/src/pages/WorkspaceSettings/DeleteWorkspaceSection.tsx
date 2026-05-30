import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { deleteWorkspace, getWorkspace, listWorkspaces } from "@/api/workspaces";
import { getActiveWorkspaceId, setActiveWorkspaceId } from "@/components/shell/workspaceActiveStorage";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DeleteWorkspaceDialog } from "./DeleteWorkspaceDialog";

export function DeleteWorkspaceSection() {
  const { t } = useTranslation("workspace");
  const navigate = useNavigate();
  const wsSlug = getActiveWorkspaceId();
  const [workspaceName, setWorkspaceName] = useState("");
  const [myRole, setMyRole] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [workspaceCount, setWorkspaceCount] = useState(1);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!wsSlug) {
      setLoaded(true);
      return;
    }
    let cancelled = false;
    void Promise.all([getWorkspace(wsSlug), listWorkspaces()])
      .then(([ws, list]) => {
        if (cancelled) return;
        setWorkspaceName(ws.name);
        setMyRole(ws.my_role ?? null);
        setWorkspaceCount(list.length);
      })
      .catch(() => {
        if (!cancelled) {
          setWorkspaceName("");
          setMyRole(null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [wsSlug]);

  const canDelete = workspaceCount > 1;

  async function handleDelete(confirmName: string) {
    if (!wsSlug) return;
    try {
      await deleteWorkspace(wsSlug, confirmName);
      toast.success(t("deleteWorkspaceSuccess", { name: workspaceName }));
      const remaining = (await listWorkspaces()).filter((w) => w.slug !== wsSlug);
      if (remaining.length > 0) {
        setActiveWorkspaceId(remaining[0].slug);
        void navigate("/workspace-settings/trash");
      } else {
        void navigate("/workspaces");
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("deleteWorkspaceFailed"));
      throw e;
    }
  }

  if (!loaded || !wsSlug || myRole !== "owner") {
    return null;
  }

  return (
    <>
      <Card className="mt-8 border-destructive/30 shadow-none">
        <CardContent className="flex flex-col gap-4 pt-6 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold text-destructive">{t("deleteWorkspaceTitle")}</h2>
            <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
              {t("deleteWorkspaceDesc")}
            </p>
            {workspaceCount <= 1 ? (
              <p className="mt-2 text-sm text-amber-700 dark:text-amber-400">
                {t("deleteWorkspaceLastOneHint")}
              </p>
            ) : null}
          </div>

          <Button
            type="button"
            variant="destructive"
            className="w-fit shrink-0 self-end sm:self-start"
            disabled={!canDelete}
            onClick={() => setOpen(true)}
          >
            {t("deleteWorkspaceButton")}
          </Button>
        </CardContent>
      </Card>

      <DeleteWorkspaceDialog
        open={open}
        onOpenChange={setOpen}
        workspaceName={workspaceName}
        onConfirm={handleDelete}
      />
    </>
  );
}
