import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { archiveProject, updateProject } from "@/api/projects";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ShellListMenuItem } from "@/components/shell/ShellListMenuItem";
import { ShellMenuAction, ShellMenuDivider, ShellMenuPanel } from "@/components/shell/ShellMenuPanel";
import { rowMenuPanelClass } from "@/components/shell/rowMenuPanelClass";
import { shellListItemClass, shellMenuIcon, shellMenuIconClass } from "@/components/shell/shellNavLinkClass";
import { cn } from "@/lib/utils";
import { notifyComingSoon } from "@/lib/uiFeedback";
import type { ProjectSummary } from "@/types/workspace";
import { RenameProjectDialog } from "../shared/RenameProjectDialog";
import { ArchiveProjectDialog } from "../shared/ArchiveProjectDialog";

export function ProjectTileMenu({
  project,
  workspaceSlug,
  variant = "default",
  onProjectUpdated,
  onProjectRemoved,
}: {
  project: ProjectSummary;
  workspaceSlug?: string;
  variant?: "default" | "tile";
  onProjectUpdated?: (patch: Partial<ProjectSummary>) => void;
  onProjectRemoved?: () => void;
}) {
  const { t } = useTranslation("projects");
  const { t: tc } = useTranslation("common");
  const [menuOpen, setMenuOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const visibility = project.visibility ?? "private";
  const projectId = project.id;

  async function copyText(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(t("copy.copied", { label }));
      setMenuOpen(false);
    } catch {
      toast.error(tc("copyFailed"));
    }
  }

  async function handleRename(newName: string) {
    if (newName === project.name) return;
    setBusy(true);
    try {
      const updated = await updateProject(project.slug, { name: newName }, workspaceSlug);
      onProjectUpdated?.({ name: updated.name });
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
        project.slug,
        { visibility: nextVisibility },
        workspaceSlug,
      );
      onProjectUpdated?.({ visibility: updated.visibility ?? nextVisibility });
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
    await archiveProject(project.slug, workspaceSlug);
    toast.success(t("archive.success"));
    setMenuOpen(false);
    onProjectRemoved?.();
  }

  function comingSoon(label: string) {
    notifyComingSoon(label);
    setMenuOpen(false);
  }

  const isTileTrigger = variant === "tile";

  return (
    <>
      <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
        {isTileTrigger ? (
          <div className="headless-menu group relative flex flex-none">
            <div>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  disabled={busy}
                  className="project-tile-menu-trigger btn2 ghost circle trigger !shadow-none"
                  aria-label={t("sidebar.openMenu")}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => e.stopPropagation()}
                >
                  <i className="far fa-ellipsis-v fa-fw text-sm text-muted-foreground" aria-hidden />
                </button>
              </DropdownMenuTrigger>
            </div>
          </div>
        ) : (
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={busy}
              className="size-8 rounded-full border border-transparent text-muted-foreground shadow-none hover:border-[var(--outline-variant)] hover:bg-[var(--state-hover)] hover:shadow-sm data-[state=open]:border-[var(--outline-variant)] data-[state=open]:bg-[var(--state-hover)]"
              aria-label={t("sidebar.openMenu")}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
            >
              <i className="far fa-ellipsis-v fa-fw text-sm" aria-hidden />
            </Button>
          </DropdownMenuTrigger>
        )}
        <ShellMenuPanel
          anchor="bottom end"
          variant="compact"
          className={cn(rowMenuPanelClass, "z-[60] !min-w-[12rem] !gap-0")}
        >
          <ShellListMenuItem
            icon="fa-clipboard"
            label={t("menu.copyProjectId")}
            onClick={() => void copyText(projectId, t("copy.projectId"))}
          />
          <ShellMenuDivider />
          <ShellListMenuItem
            icon="fa-right-left"
            label={t("menu.moveProject")}
            onClick={() => comingSoon(t("menu.moveProject"))}
          />
          <ShellListMenuItem
            icon="fa-clone"
            label={t("menu.duplicateProject")}
            onClick={() => comingSoon(t("menu.duplicateProject"))}
          />
          <ShellListMenuItem
            icon="fa-copy"
            label={t("menu.copyImagesToProject")}
            onClick={() => comingSoon(t("menu.copyImagesToProject"))}
          />
          <ShellListMenuItem
            icon="fa-code-merge"
            label={t("menu.mergeProject")}
            onClick={() => comingSoon(t("menu.mergeProject"))}
          />
          <ShellMenuDivider />
          <ShellListMenuItem
            icon="fa-pencil"
            label={t("menu.rename")}
            onClick={() => {
              setMenuOpen(false);
              window.setTimeout(() => setRenameOpen(true), 0);
            }}
          />
          <ShellListMenuItem
            icon="fa-user-pen"
            label={t("menu.changeOwner")}
            onClick={() => comingSoon(t("menu.changeOwner"))}
          />
          <ShellMenuAction onSelect={() => void handleToggleVisibility()}>
            <button
              type="button"
              role="menuitem"
              disabled={busy}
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
        currentName={project.name}
        onSubmit={(newName) => void handleRename(newName)}
      />

      <ArchiveProjectDialog
        open={archiveOpen}
        onOpenChange={setArchiveOpen}
        projectName={project.name}
        projectSlug={project.slug}
        onConfirm={async (opts) => {
          try {
            await handleArchiveConfirm(opts);
          } catch (e) {
            toast.error(e instanceof Error ? e.message : t("archive.failed"));
            throw e;
          }
        }}
      />
    </>
  );
}
