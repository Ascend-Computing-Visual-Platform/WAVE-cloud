import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DataGrid, type GridColDef } from "@/components/ui/datagrid";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { M3Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { InviteRoleMenu } from "./InviteRoleMenu";
import { displayMemberRole, inviteRoleLabel } from "./membersConstants";
import { settingsPageClass } from "./planBillingConstants";
import { updateWorkspace, type WorkspaceMember } from "@/api/workspaces";
import { useWorkspaceMembers } from "./useWorkspaceMembers";

export function WorkspaceMembersTab() {
  const { t } = useTranslation("workspace");
  const { t: tc } = useTranslation("common");
  const {
    wsSlug,
    workspaceName,
    workspaceDescription,
    refresh,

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

  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editing, setEditing] = useState(false);

  function openEdit() {
    setEditName(workspaceName);
    setEditDesc(workspaceDescription ?? "");
    setEditOpen(true);
  }

  async function handleSaveWorkspace() {
    if (!wsSlug) return;
    setEditing(true);
    try {
      await updateWorkspace(wsSlug, {
        display_name: editName.trim() || undefined,
        description: editDesc.trim() || undefined,
      });
      toast.success("工作区已更新");
      setEditOpen(false);
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "更新失败");
    } finally {
      setEditing(false);
    }
  }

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
                    onChangeMemberRole(row.user_id, v).catch(() => { });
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
                      onRemoveMember(row.user_id).catch(() => { });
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
  }, [t, tc, onChangeMemberRole, onRemoveMember]);

  if (!wsSlug) {
    return (
      <div className={settingsPageClass}>
        <EmptyState title={t("noWorkspaceSelected")} description={t("noWorkspaceSelectedDesc")} />
      </div>
    );
  }

  return (
    <div className={settingsPageClass}>
      <div className="mb-6 rounded-xl border border-white/[0.06] bg-[var(--surface-container)] p-5 shadow-none">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface-container-high)] text-primary">
                <i className="far fa-building text-base" aria-hidden />
              </span>
              <h2 className="truncate text-lg font-semibold text-foreground">{workspaceName}</h2>
            </div>
            {workspaceDescription ? (
              <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{workspaceDescription}</p>
            ) : null}
          </div>
          <Button type="button" variant="outline" size="sm" className="shrink-0 gap-1.5" onClick={openEdit}>
            <i className="far fa-pen text-xs" aria-hidden />
            编辑
          </Button>
        </div>
      </div>

      <h2 className="text-base font-semibold text-foreground mb-4">{t("inviteTeamMembers")}</h2>
      <p className="flex items-center gap-2 text-sm text-muted-foreground mb-4">
        <i className="far fa-envelope" aria-hidden />
        {t("seatsAvailable", { count: seatsAvailable })}
      </p>
      <div className="rounded-xl border border-white/[0.06] bg-[var(--surface-container)] p-5 shadow-none mb-6">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-center">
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

          <div className="border-t border-[var(--divider)] pt-4">
            <div className="mb-2 text-sm text-muted-foreground">{t("orShareInviteLink")}</div>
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
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <h2 className="text-base font-semibold text-foreground">{t("teamMembersWithAccess")}</h2>
        <div className="flex items-center gap-2">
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

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>编辑工作区</DialogTitle>
            <DialogDescription>更新工作区名称与描述。</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="ws-name" className="text-xs font-medium text-muted-foreground">名称</label>
              <Input
                id="ws-name"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                placeholder="工作区名称"
                className="h-10"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="ws-desc" className="text-xs font-medium text-muted-foreground">描述</label>
              <Textarea
                id="ws-desc"
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
                placeholder="工作区描述（可选）"
                rows={3}
                className="bg-[var(--surface-container)] border-[var(--outline-variant)] focus:border-primary"
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" disabled={editing} onClick={() => setEditOpen(false)}>
              {tc("cancel")}
            </Button>
            <Button
              type="button"
              disabled={editing || !editName.trim()}
              onClick={() => void handleSaveWorkspace()}
            >
              {editing ? "正在保存…" : tc("save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
