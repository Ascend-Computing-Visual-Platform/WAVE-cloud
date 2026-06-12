import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { archiveProject, updateProject } from "@/api/projects";
import { getActiveWorkspaceId } from "@/components/shell/workspaceActiveStorage";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ShellListMenuItem } from "@/components/shell/ShellListMenuItem";
import {
  ShellMenuAction,
  ShellMenuDivider,
  ShellMenuPanel,
} from "@/components/shell/ShellMenuPanel";
import { rowMenuPanelClass } from "@/components/shell/rowMenuPanelClass";
import { shellListItemClass, shellMenuIcon, shellMenuIconClass } from "@/components/shell/shellNavLinkClass";
import { cn } from "@/lib/utils";
import type { ProjectTypeId } from "./projectTypes";
import { pe } from "./projectM3Classes";
import { ProjectOverviewDialog } from "./ProjectOverviewDialog";
import { RenameProjectDialog } from "./RenameProjectDialog";
import { ArchiveProjectDialog } from "./ArchiveProjectDialog";
import { formatProjectDisplayLabel } from "./projectI18nUtils";
import {
  buildProjectsListHref,
  projectRouteQueryFromSearch,
} from "./projectRouteQuery";

export function ProjectSidebarTitleRow({
  projectName,
  projectId,
  projectSlug,
  projectType,
  visibility,
  workspaceSlug,
  updatedAt,
  onMetaChange,
}: {
  projectName: string;
  projectId: string;
  projectSlug: string;
  projectType: ProjectTypeId;
  visibility: "public" | "private";
  workspaceSlug?: string;
  updatedAt?: string;
  onMetaChange?: (patch: { name?: string; visibility?: "public" | "private" }) => void;
}) {
  const { t } = useTranslation("projects");
  const { t: tc } = useTranslation("common");
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const [renameOpen, setRenameOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const displayLabel = formatProjectDisplayLabel(projectName);

  async function copyText(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(t("copy.copied", { label }));
    } catch {
      toast.error(tc("copyFailed"));
    }
  }

  async function handleRename(newName: string) {
    if (newName === projectName) return;
    setBusy(true);
    try {
      const updated = await updateProject(projectSlug, { name: newName }, workspaceSlug);
      onMetaChange?.({ name: updated.name });
      toast.success(t("renameDialog.success"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("renameDialog.failed"));
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleVisibility() {
    const nextVisibility = visibility === "public" ? "private" : "public";
    setBusy(true);
    try {
      const updated = await updateProject(
        projectSlug,
        { visibility: nextVisibility },
        workspaceSlug,
      );
      onMetaChange?.({ visibility: updated.visibility ?? nextVisibility });
      toast.success(
        nextVisibility === "private"
          ? t("visibility.setPrivateSuccess")
          : t("visibility.setPublicSuccess"),
      );
      setMenuOpen(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("visibility.updateFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function handleArchiveConfirm(opts: { deleteAssetImages: boolean }) {
    void opts;
    await archiveProject(projectSlug, workspaceSlug);
    toast.success(t("archive.success"));
    setMenuOpen(false);
    const routeQuery = projectRouteQueryFromSearch(search);
    if (!routeQuery.workspace) {
      const ws = workspaceSlug ?? getActiveWorkspaceId();
      if (ws) routeQuery.workspace = ws;
    }
    void navigate(buildProjectsListHref(routeQuery));
  }

  return (
    <div className={pe.sidebarProjectRow}>
      <span
        role="button"
        tabIndex={0}
        className={pe.sidebarProjectTitle}
        title={displayLabel}
        onClick={() => void copyText(displayLabel, t("copy.projectName"))}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            void copyText(displayLabel, t("copy.projectName"));
          }
        }}
      >
        {displayLabel}
      </span>

      <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={busy}
            className="shrink-0 rounded-full text-muted-foreground shadow-none hover:bg-[var(--state-hover)] active:bg-[var(--state-pressed)] data-[state=open]:bg-[var(--menu-list-item-active-bg)] data-[state=open]:text-[var(--menu-list-item-active-fg)]"
            aria-label={t("sidebar.openMenu")}
          >
            <i className="far fa-ellipsis-v fa-fw text-sm" aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <ShellMenuPanel
          anchor="bottom end"
          variant="compact"
          className={cn(rowMenuPanelClass, "!min-w-[12rem] !gap-0")}
        >
          <ShellListMenuItem
            icon="fa-copy"
            label={t("menu.copyProjectId")}
            onClick={() => void copyText(projectId, t("copy.projectId"))}
          />
          <ShellMenuDivider />
          <ShellListMenuItem
            icon="fa-pencil"
            label={t("menu.rename")}
            onClick={() => {
              setMenuOpen(false);
              setRenameOpen(true);
            }}
          />
          <ShellMenuAction onSelect={() => void handleToggleVisibility()}>
            <button
              type="button"
              disabled={busy}
              tabIndex={-1}
              className={shellListItemClass({ className: "gap-2 px-3 py-1.5 font-normal" })}
            >
              <i
                className={cn(
                  shellMenuIcon(visibility === "public" ? "fa-lock" : "fa-globe"),
                  shellMenuIconClass(),
                )}
                aria-hidden
              />
              <span className="min-w-0 flex-1 truncate pt-0.5">
                {visibility === "public" ? t("menu.setPrivate") : t("menu.setPublic")}
              </span>
              {visibility === "public" ? (
                <span className="pointer-events-none ml-1 inline-flex size-5 shrink-0 items-center justify-center rounded-[var(--radius-xs)] bg-amber-100 text-amber-700 dark:bg-amber-950/80 dark:text-amber-400">
                  <i className="fas fa-lock text-[10px]" aria-hidden />
                </span>
              ) : null}
            </button>
          </ShellMenuAction>
          <ShellListMenuItem
            icon="fa-book-open"
            label={t("menu.overview")}
            onClick={() => {
              setMenuOpen(false);
              setOverviewOpen(true);
            }}
          />
          <ShellMenuDivider />
          <ShellListMenuItem
            icon="fa-trash-alt"
            label={t("menu.moveToTrash")}
            danger
            onClick={() => {
              setMenuOpen(false);
              window.setTimeout(() => setArchiveOpen(true), 0);
            }}
          />
        </ShellMenuPanel>
      </DropdownMenu>

      <RenameProjectDialog
        open={renameOpen}
        onOpenChange={setRenameOpen}
        currentName={projectName}
        onSubmit={(newName) => void handleRename(newName)}
      />
      <ProjectOverviewDialog
        open={overviewOpen}
        onOpenChange={setOverviewOpen}
        workspaceSlug={workspaceSlug}
        projectSlug={projectSlug}
        projectType={projectType}
        fallbackName={projectName}
        fallbackId={projectId}
        fallbackVisibility={visibility}
        fallbackUpdatedAt={updatedAt}
      />

      <ArchiveProjectDialog
        open={archiveOpen}
        onOpenChange={setArchiveOpen}
        projectName={projectName}
        projectSlug={projectSlug}
        onConfirm={async (opts) => {
          try {
            await handleArchiveConfirm(opts);
          } catch (e) {
            toast.error(e instanceof Error ? e.message : t("archive.failed"));
            throw e;
          }
        }}
      />
    </div>
  );
}
