import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  M3DialogTargetBox,
  M3DialogWarningBanner,
} from "@/components/dialogs/M3DialogShell";
import { RoboflowConfirmDialog } from "@/pages/Projects/shared/RoboflowConfirmDialog";

export function DeleteWorkspaceDialog({
  open,
  onOpenChange,
  workspaceName,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceName: string;
  onConfirm: (confirmName: string) => Promise<void>;
}) {
  const { t } = useTranslation("workspace");
  const { t: tc } = useTranslation("common");
  const [confirmName, setConfirmName] = useState("");
  const [busy, setBusy] = useState(false);

  const nameMatches =
    confirmName.trim().toLowerCase() === workspaceName.trim().toLowerCase();

  function handleOpenChange(next: boolean) {
    if (busy) return;
    if (next) setConfirmName("");
    onOpenChange(next);
  }

  async function handleConfirm() {
    if (!nameMatches) return;
    setBusy(true);
    try {
      await onConfirm(confirmName.trim());
      handleOpenChange(false);
    } catch {
      // 保持弹窗打开以便重试
    } finally {
      setBusy(false);
    }
  }

  return (
    <RoboflowConfirmDialog
      open={open}
      onOpenChange={handleOpenChange}
      title={t("deleteWorkspaceConfirmTitle")}
      icon="far fa-trash-alt"
      iconClassName="text-destructive"
      cancelLabel={tc("cancel")}
      confirmLabel={busy ? t("deleteWorkspaceDeleting") : t("deleteWorkspaceButton")}
      confirmDisabled={!nameMatches}
      confirmBusy={busy}
      onConfirm={handleConfirm}
    >
      <M3DialogWarningBanner>{t("deleteWorkspaceConfirmDesc")}</M3DialogWarningBanner>

      <M3DialogTargetBox label={t("deleteWorkspaceNameLabel")} value={workspaceName} />

      <div className="flex flex-col gap-2">
        <Label htmlFor="delete-workspace-confirm" className="text-sm font-medium text-foreground">
          {t("deleteWorkspaceNameHint", { name: workspaceName })}
        </Label>
        <Input
          id="delete-workspace-confirm"
          placeholder={workspaceName}
          value={confirmName}
          autoComplete="off"
          className="h-10 shadow-none"
          onChange={(e) => setConfirmName(e.target.value)}
        />
      </div>

      <p className="text-sm font-medium text-foreground">{t("deleteWorkspaceIrreversible")}</p>
    </RoboflowConfirmDialog>
  );
}
