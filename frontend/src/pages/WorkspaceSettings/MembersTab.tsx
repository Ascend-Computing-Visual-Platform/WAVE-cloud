import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DataGrid, type GridColDef } from "@/components/ui/datagrid";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { M3Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { WorkspaceSettingsTitle } from "./WorkspaceSettingsTitle";
import { InviteRoleMenu } from "./InviteRoleMenu";
import { displayMemberRole, inviteRoleLabel, settingsPageClass } from "./membersConstants";
import type { WorkspaceMember } from "@/api/workspaces";
import { useWorkspaceMembers } from "./useWorkspaceMembers";

export function WorkspaceMembersTab() {
  const { t } = useTranslation("workspace");
  const { t: tc } = useTranslation("common");
  const {
    wsSlug,
    workspaceName,
    seatsAvailable,
    loading,
    inviteEmails,
    setInviteEmails,
    inviteRole,
    setInviteRole,
    linkRole,
    inviteLoading,
    inviteUrl,
    sortBy,
    setSortBy,
    roleFilter,
    setRoleFilter,
    sortedMembers,
    onSendInvite,
    onLinkRoleChange,
    onCopyInviteLink,
    onChangeMemberRole,
    onRemoveMember,
  } = useWorkspaceMembers();

  const inviteRoleLabelText = inviteRoleLabel(inviteRole);
  const linkRoleLabelText = inviteRoleLabel(linkRole);

  const memberColumns = useMemo((): GridColDef<WorkspaceMember>[] => {
    return [
      {
        field: "display_name",
        headerName: tc("name"),
        flex: 1,
        minWidth: 200,
        renderCell: ({ row }) => (
          <>
            <span className="mr-2 font-medium text-primary">
              {row.display_name || row.username}
            </span>
            <span className="text-muted-foreground">{row.email ?? row.username}</span>
          </>
        ),
      },
      {
        field: "role",
        headerName: tc("role"),
        width: 140,
        valueFormatter: (value) => displayMemberRole(String(value)),
      },
      {
        field: "id",
        headerName: "",
        type: "actions",
        width: 180,
        sortable: false,
        renderCell: ({ row }) => {
          const isOwner = row.role === "owner";
          const isSelf = row.user_id === (window as unknown as Record<string, unknown>).__CURRENT_USER_ID__;
          return (
            <div className="flex items-center gap-1">
              <M3Select
                value={row.role}
                disabled={isOwner}
                onValueChange={(v) => {
                  if (v !== row.role) {
                    onChangeMemberRole(row.user_id, v).catch(() => {});
                  }
                }}
                options={[
                  { value: "admin", label: inviteRoleLabel("admin") },
                  { value: "member", label: inviteRoleLabel("member") },
                ]}
              />
              {!isOwner && !isSelf && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t("removeMember")}
                  onClick={() => {
                    if (confirm(t("confirmRemoveMember", { name: row.display_name || row.username }))) {
                      onRemoveMember(row.user_id).catch(() => {});
                    }
                  }}
                >
                  <i className="far fa-user-minus text-destructive" aria-hidden />
                </Button>
              )}
            </div>
          );
        },
      },
    ];
  }, [t, tc, inviteRoleLabel, onChangeMemberRole, onRemoveMember]);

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

      <Card className="gap-6">
        <CardHeader>
          <h2 className="text-lg font-semibold text-foreground">{t("membersTitle")}</h2>
          <p className="text-sm text-muted-foreground">{t("membersDesc")}</p>
        </CardHeader>

        <CardContent className="flex flex-col gap-6">
          <div className="flex flex-col gap-4 lg:flex-row">
            <section className="flex-1 rounded-xl border border-border bg-muted/30 p-4 lg:w-3/4">
              <h3 className="text-base font-semibold text-foreground">{t("inviteTeamMembers")}</h3>
              <p className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
                <i className="far fa-envelope" aria-hidden />
                <span>{t("seatsAvailable", { count: seatsAvailable })}</span>
              </p>

              <div className="mt-4 flex flex-col gap-3 md:flex-row md:flex-wrap md:items-center md:justify-end">
                <Input
                  className="min-w-0 flex-1 font-normal"
                  placeholder={t("inviteEmailPlaceholder")}
                  value={inviteEmails}
                  onChange={(e) => setInviteEmails(e.target.value)}
                />
                <InviteRoleMenu label={inviteRoleLabelText} value={inviteRole} onChange={setInviteRole} />
                <Button
                  type="button"
                  disabled={inviteLoading}
                  className="gap-2"
                  onClick={() => void onSendInvite()}
                >
                  <i className="far fa-paper-plane" aria-hidden />
                  {t("sendInvite")}
                </Button>
              </div>

              <div className="mt-4 flex flex-col gap-2">
                <div className="text-sm text-muted-foreground">{t("orShareInviteLink")}</div>
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    readOnly
                    className="min-w-0 flex-1 font-mono text-xs"
                    placeholder={t("generatingInviteUrl")}
                    value={inviteUrl}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="shrink-0 gap-1.5"
                    onClick={() => void onCopyInviteLink()}
                  >
                    <i className="far fa-copy" aria-hidden />
                    {tc("copy")}
                  </Button>
                  <InviteRoleMenu
                    label={linkRoleLabelText}
                    value={linkRole}
                    onChange={onLinkRoleChange}
                  />
                </div>
              </div>
            </section>

            <aside className="flex w-full flex-col items-center gap-3 rounded-xl border border-border bg-muted/30 p-4 text-center lg:w-1/4">
              <span className="flex size-10 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                <i className="far fa-users" aria-hidden />
              </span>
              <p className="font-semibold text-foreground">{t("rolesBeyondAdmin")}</p>
              <p className="text-sm text-muted-foreground">
                {t("rbacUpgradeDesc")}{" "}
                <a
                  href="https://docs.roboflow.com/team-members/role-based-access-control"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary underline-offset-2 hover:underline"
                >
                  {tc("learnMore")}
                </a>
                .
              </p>
              <Button
                type="button"
                size="sm"
                className="gap-1.5"
                onClick={() => toast.info(`${tc("upgrade")} - 功能开发中`)}
              >
                <i className="far fa-arrow-up text-xs" aria-hidden />
                {tc("upgrade")}
              </Button>
            </aside>
          </div>

          <section className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-foreground">{t("teamMembersWithAccess")}</h3>
              <div className="flex flex-wrap items-center gap-2">
                <M3Select
                  value={sortBy}
                  onValueChange={(v) => setSortBy(v as "name" | "role")}
                  aria-label={t("sortByName")}
                  options={[
                    { value: "name", label: t("sortByName") },
                    { value: "role", label: t("sortByRole") },
                  ]}
                />
                <M3Select
                  value={roleFilter || "_all"}
                  onValueChange={(v) => setRoleFilter(v === "_all" ? "" : v)}
                  aria-label={t("allRoles")}
                  options={[
                    { value: "_all", label: t("allRoles") },
                    { value: t("roleAdmin"), label: t("roleAdmin") },
                    { value: t("roleMember"), label: t("roleMember") },
                  ]}
                />
              </div>
            </div>

            {loading ? (
              <Skeleton className="h-32 w-full" />
            ) : sortedMembers.length === 0 ? (
              <EmptyState title={t("noMembers")} description={t("noMembersDesc")} />
            ) : (
              <DataGrid
                rows={sortedMembers}
                columns={memberColumns}
                getRowId={(row) => row.id}
                autoHeight
                hideFooter
              />
            )}
          </section>
        </CardContent>
      </Card>
    </div>
  );
}
