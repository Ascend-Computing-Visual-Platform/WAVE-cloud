import { useState } from "react";
import { useTranslation } from "react-i18next";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { M3DialogTargetBox } from "@/components/dialogs/M3DialogShell";
import { cn } from "@/lib/utils";
import { M3ConfirmDialog } from "../shared/M3ConfirmDialog";

export type FolderDeleteProjectAction = "move_to_parent" | "archive";

export function DeleteFolderDialog({
  open,
  onOpenChange,
  folderName,
  projectCount,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  folderName: string;
  projectCount: number;
  onConfirm: (projectAction: FolderDeleteProjectAction) => Promise<void>;
}) {
  const { t } = useTranslation("projects");
  const { t: tc } = useTranslation("common");
  const [busy, setBusy] = useState(false);
  const [projectAction, setProjectAction] =
    useState<FolderDeleteProjectAction>("move_to_parent");

  function handleOpenChange(next: boolean) {
    if (!busy) {
      if (next) setProjectAction("move_to_parent");
      onOpenChange(next);
    }
  }

  async function handleConfirm() {
    setBusy(true);
    try {
      await onConfirm(projectAction);
      onOpenChange(false);
    } catch {
      // 保持弹窗打开以便重试
    } finally {
      setBusy(false);
    }
  }

  return (
    <M3ConfirmDialog
      open={open}
      onOpenChange={handleOpenChange}
      title={t("folder.deleteDialogTitle")}
      icon="far fa-trash-alt"
      iconClassName="text-destructive"
      cancelLabel={tc("cancel")}
      confirmLabel={t("folder.deleteDialogConfirm")}
      confirmBusy={busy}
      onConfirm={handleConfirm}
    >
      <M3DialogTargetBox label={t("folder.deleteDialogTargetLabel")} value={folderName} />
      <p className="text-sm leading-relaxed text-muted-foreground">
        {projectCount > 0
          ? t("folder.deleteDialogDescWithProjects", { count: projectCount })
          : t("folder.deleteDialogDesc")}
      </p>
      {projectCount > 0 ? (
        <div className="flex flex-col gap-3">
          <p className="text-sm font-medium text-foreground">
            {t("folder.deleteProjectActionLabel")}
          </p>
          <RadioGroup
            value={projectAction}
            onValueChange={(v) => setProjectAction(v as FolderDeleteProjectAction)}
            className="flex flex-col gap-2"
          >
            <label
              htmlFor="folder-delete-move"
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-[var(--radius-sm)] border px-3 py-2.5",
                projectAction === "move_to_parent"
                  ? "border-primary bg-primary/5"
                  : "border-[var(--outline-variant)]",
              )}
            >
              <RadioGroupItem id="folder-delete-move" value="move_to_parent" className="mt-0.5" />
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="text-sm font-medium text-foreground">
                  {t("folder.deleteActionMoveToParent")}
                </span>
                <span className="text-xs text-muted-foreground">
                  {t("folder.deleteActionMoveToParentHint")}
                </span>
              </div>
            </label>
            <label
              htmlFor="folder-delete-archive"
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-[var(--radius-sm)] border px-3 py-2.5",
                projectAction === "archive"
                  ? "border-primary bg-primary/5"
                  : "border-[var(--outline-variant)]",
              )}
            >
              <RadioGroupItem id="folder-delete-archive" value="archive" className="mt-0.5" />
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="text-sm font-medium text-foreground">
                  {t("folder.deleteActionArchiveProjects")}
                </span>
                <span className="text-xs text-muted-foreground">
                  {t("folder.deleteActionArchiveProjectsHint")}
                </span>
              </div>
            </label>
          </RadioGroup>
        </div>
      ) : null}
      <p className="text-sm font-medium text-foreground">{t("folder.deleteDialogIrreversible")}</p>
    </M3ConfirmDialog>
  );
}
