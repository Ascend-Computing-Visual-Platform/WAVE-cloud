import { useCallback, useEffect, useState, startTransition } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { createCustomRole, listCustomRoles, type CustomRoleItem } from "@/api/roles";
import { getActiveWorkspaceId } from "@/components/shell/workspaceActiveStorage";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { WorkspaceSettingsTitle } from "./WorkspaceSettingsTitle";

const settingsPageClass = "w-full p-6 pb-10 md:px-8";

export function WorkspaceRolesTab() {
  const { t } = useTranslation("workspace");
  const { t: tc } = useTranslation("common");
  const wsSlug = getActiveWorkspaceId();
  const [roles, setRoles] = useState<CustomRoleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [creating, setCreating] = useState(false);

  const refresh = useCallback(async () => {
    if (!wsSlug) {
      setRoles([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      setRoles(await listCustomRoles(wsSlug));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("loadRolesFailed"));
      setRoles([]);
    } finally {
      setLoading(false);
    }
  }, [wsSlug, t]);

  useEffect(() => {
    startTransition(() => {
      void refresh();
    });
  }, [refresh]);

  async function handleCreate() {
    if (!wsSlug || !name.trim()) return;
    setCreating(true);
    try {
      await createCustomRole(wsSlug, name.trim());
      setName("");
      toast.success(t("roleCreated"));
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : tc("createFailed"));
    } finally {
      setCreating(false);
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
      <WorkspaceSettingsTitle workspaceName={wsSlug} />

      <Card>
        <CardHeader>
          <h2 className="text-lg font-semibold text-foreground">{t("customRolesTitle")}</h2>
          <p className="text-sm text-muted-foreground">{t("customRolesDesc")}</p>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          <div className="flex flex-wrap items-end gap-3">
            <Input
              className="min-w-[12rem] flex-1"
              placeholder={t("roleNamePlaceholder")}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Button type="button" disabled={creating || !name.trim()} onClick={() => void handleCreate()}>
              {t("createRole")}
            </Button>
          </div>

          {loading ? (
            <Skeleton className="h-20 w-full" />
          ) : roles.length === 0 ? (
            <EmptyState title={t("noCustomRoles")} description={t("noCustomRolesDesc")} />
          ) : (
            <ul className="divide-y divide-[var(--divider)] rounded-lg bg-[var(--surface-container)]">
              {roles.map((r) => (
                <li key={r.id} className="px-4 py-3">
                  <p className="font-medium text-foreground">{r.name}</p>
                  {r.description ? (
                    <p className="mt-1 text-sm text-muted-foreground">{r.description}</p>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
