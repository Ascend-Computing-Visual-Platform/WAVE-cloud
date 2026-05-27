import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/Skeleton";
import { notifyComingSoon } from "@/lib/uiFeedback";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { WorkspaceSettingsTitle } from "./WorkspaceSettingsTitle";
import { InviteRoleMenu } from "./InviteRoleMenu";
import { displayMemberRole, inviteRoleLabel, settingsPageClass } from "./membersConstants";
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
  } = useWorkspaceMembers();

  const inviteRoleLabelText = inviteRoleLabel(inviteRole);
  const linkRoleLabelText = inviteRoleLabel(linkRole);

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
                onClick={() => notifyComingSoon(tc("upgrade"))}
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
                <select
                  className="h-9 rounded-full border border-border bg-background px-4 text-sm outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as "name" | "role")}
                >
                  <option value="name">{t("sortByName")}</option>
                  <option value="role">{t("sortByRole")}</option>
                </select>
                <select
                  className="h-9 rounded-full border border-border bg-background px-4 text-sm outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring"
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                >
                  <option value="">{t("allRoles")}</option>
                  <option value={t("roleAdmin")}>{t("roleAdmin")}</option>
                  <option value={t("roleMember")}>{t("roleMember")}</option>
                </select>
              </div>
            </div>

            {loading ? (
              <Skeleton className="h-32 w-full" />
            ) : sortedMembers.length === 0 ? (
              <EmptyState title={t("noMembers")} description={t("noMembersDesc")} />
            ) : (
              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border bg-muted/40">
                    <tr>
                      <th className="px-4 py-2 font-medium text-foreground">{tc("name")}</th>
                      <th className="px-4 py-2 font-medium text-foreground">{tc("role")}</th>
                      <th className="w-10 px-2 py-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {sortedMembers.map((m) => (
                      <tr key={m.id} className="border-b border-border last:border-0">
                        <td className="px-4 py-3">
                          <span className="mr-2 font-medium text-primary">
                            {m.display_name || m.username}
                          </span>
                          <span className="text-muted-foreground">{m.email ?? m.username}</span>
                        </td>
                        <td className="px-4 py-3 text-foreground">{displayMemberRole(m.role)}</td>
                        <td className="px-2 py-3">
                          <button
                            type="button"
                            className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
                            aria-label={t("memberActions")}
                            onClick={() => notifyComingSoon(t("memberActions"))}
                          >
                            <i className="fal fa-ellipsis-v" aria-hidden />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </CardContent>
      </Card>
    </div>
  );
}
