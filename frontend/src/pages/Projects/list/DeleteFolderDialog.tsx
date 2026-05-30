import { useState } from "react";
import { useTranslation } from "react-i18next";
import { M3DialogTargetBox } from "@/components/dialogs/M3DialogShell";
import { RoboflowConfirmDialog } from "../shared/RoboflowConfirmDialog";

export function DeleteFolderDialog({
  open,
  onOpenChange,
  folderName,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  folderName: string;
  onConfirm: () => Promise<void>;
}) {
  const { t } = useTranslation("projects");
  const { t: tc } = useTranslation("common");
  const [busy, setBusy] = useState(false);

  async function handleConfirm() {
    setBusy(true);
    try {
      await onConfirm();
      onOpenChange(false);
    } catch {
      // 保持弹窗打开以便重试
    } finally {
      setBusy(false);
    }
  }

  return (
    <RoboflowConfirmDialog
      open={open}
      onOpenChange={(next) => {
        if (!busy) onOpenChange(next);
      }}
      title={t("folder.deleteDialogTitle")}
      icon="far fa-trash-alt"
      iconClassName="text-destructive"
      cancelLabel={tc("cancel")}
      confirmLabel={t("folder.deleteDialogConfirm")}
      confirmBusy={busy}
      onConfirm={handleConfirm}
    >
      <M3DialogTargetBox label={t("folder.deleteDialogTargetLabel")} value={folderName} />
      <p className="text-sm leading-relaxed text-muted-foreground">{t("folder.deleteDialogDesc")}</p>
      <p className="text-sm font-medium text-foreground">{t("folder.deleteDialogIrreversible")}</p>
    </RoboflowConfirmDialog>
  );
}
