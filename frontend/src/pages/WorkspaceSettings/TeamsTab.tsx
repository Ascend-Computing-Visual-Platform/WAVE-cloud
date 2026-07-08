import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { WorkspaceSettingsTitle } from "./WorkspaceSettingsTitle";
import { useWorkspaceTeams } from "./useWorkspaceTeams";

const settingsPageClass = "w-full p-6 pb-10 md:px-8";

export function WorkspaceTeamsTab() {
  const { t } = useTranslation("workspace");
  const { t: tc } = useTranslation("common");
  const { wsSlug, teams, loading, error, onCreateTeam } = useWorkspaceTeams();
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);

  async function handleCreate() {
    const name = newName.trim();
    if (!name) return;
    setCreating(true);
    try {
      await onCreateTeam(name);
      setNewName("");
      toast.success(t("teamCreated"));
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
          <h2 className="text-lg font-semibold text-foreground">{t("teams")}</h2>
          <p className="text-sm text-muted-foreground">{t("teamsDesc")}</p>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          <div className="flex flex-wrap items-end gap-3">
            <Input
              className="min-w-[12rem] flex-1"
              placeholder={t("newTeamPlaceholder")}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
            <Button type="button" disabled={creating || !newName.trim()} onClick={() => void handleCreate()}>
              {t("createTeam")}
            </Button>
          </div>

          {error ? <p className="text-sm text-destructive">{error}</p> : null}

          {loading ? (
            <div className="space-y-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : teams.length === 0 ? (
            <EmptyState title={t("noTeams")} description={t("noTeamsDesc")} />
          ) : (
            <ul className="divide-y divide-[var(--divider)] rounded-lg bg-[var(--surface-container)]">
              {teams.map((team) => (
                <li key={String(team.id)}>
                  <Link
                    to={`/workspace-settings/teams/${team.slug}`}
                    className="flex items-center justify-between px-4 py-3 text-sm hover:bg-[var(--state-hover)]"
                  >
                    <span className="font-medium text-foreground">{team.name}</span>
                    <i className="far fa-chevron-right text-muted-foreground" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
