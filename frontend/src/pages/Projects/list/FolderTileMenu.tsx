import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { deleteFolder, renameFolder, type FolderSummary } from "@/api/folders";
import {
  DropdownMenu,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ShellListMenuItem } from "@/components/shell/ShellListMenuItem";
import { ShellMenuDivider, ShellMenuPanel } from "@/components/shell/ShellMenuPanel";
import { rowMenuPanelClass } from "@/components/shell/rowMenuPanelClass";
import { cn } from "@/lib/utils";
import { DeleteFolderDialog, type FolderDeleteProjectAction } from "./DeleteFolderDialog";

export function FolderTileMenu({
  folder,
  workspaceSlug,
  onFolderUpdated,
  onFolderRemoved,
}: {
  folder: FolderSummary;
  workspaceSlug?: string;
  onFolderUpdated?: (patch: Partial<FolderSummary>) => void;
  onFolderRemoved?: () => void;
}) {
  const { t } = useTranslation("projects");
  const { t: tc } = useTranslation("common");
  const [menuOpen, setMenuOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function handleRename() {
    const nextName = window.prompt(t("folder.renamePrompt"), folder.name);
    if (!nextName || nextName.trim() === folder.name) return;
    setBusy(true);
    try {
      const updated = await renameFolder(folder.slug, nextName.trim(), workspaceSlug);
      onFolderUpdated?.({ name: updated.name, updated_at: updated.updated_at });
      toast.success(t("folder.renameSuccess", { name: updated.name }));
      setMenuOpen(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : tc("loadFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteConfirm(projectAction: FolderDeleteProjectAction) {
    try {
      await deleteFolder(folder.slug, workspaceSlug, projectAction);
      toast.success(t("folder.deleteSuccess", { name: folder.name }));
      setMenuOpen(false);
      onFolderRemoved?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : tc("loadFailed"));
      throw e;
    }
  }

  return (
    <>
      <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
        <div className="headless-menu group relative flex flex-none">
          <div>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                disabled={busy}
                className={cn(
                  "project-tile-menu-trigger btn2 ghost circle trigger !shadow-none",
                )}
                aria-label={t("sidebar.openMenu")}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
              >
                <i className="far fa-ellipsis-v fa-fw text-sm text-muted-foreground" aria-hidden />
              </button>
            </DropdownMenuTrigger>
          </div>
        </div>
        <ShellMenuPanel
          anchor="bottom end"
          variant="compact"
          className={cn(rowMenuPanelClass, "z-[60] !min-w-[12rem] !gap-0")}
        >
          <ShellListMenuItem
            icon="fa-pencil"
            label={t("menu.rename")}
            onClick={() => void handleRename()}
          />
          <ShellMenuDivider />
          <ShellListMenuItem
            icon="fa-trash-alt"
            label={t("folder.delete")}
            danger
            onClick={() => {
              setMenuOpen(false);
              window.setTimeout(() => setDeleteOpen(true), 0);
            }}
          />
        </ShellMenuPanel>
      </DropdownMenu>

      <DeleteFolderDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        folderName={folder.name}
        projectCount={folder.project_count}
        onConfirm={handleDeleteConfirm}
      />
    </>
  );
}
