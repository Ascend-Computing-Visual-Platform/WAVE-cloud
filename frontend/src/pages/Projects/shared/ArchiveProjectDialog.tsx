import { useEffect, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { M3DialogWarningBanner } from "@/components/dialogs/M3DialogShell";
import { RoboflowConfirmDialog } from "./RoboflowConfirmDialog";

export function ArchiveProjectDialog({
  open,
  onOpenChange,
  projectName,
  projectSlug,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectName: string;
  projectSlug: string;
  onConfirm: (opts: { deleteAssetImages: boolean }) => Promise<void>;
}) {
  const { t } = useTranslation("projects");
  const { t: tc } = useTranslation("common");
  const [confirmSlug, setConfirmSlug] = useState("");
  const [deleteAssetImages, setDeleteAssetImages] = useState(false);
  const [busy, setBusy] = useState(false);

  const slugMatches = confirmSlug === projectSlug;

  useEffect(() => {
    if (open) {
      setConfirmSlug("");
      setDeleteAssetImages(false);
      setBusy(false);
    }
  }, [open, projectSlug]);

  function handleOpenChange(next: boolean) {
    if (busy) return;
    onOpenChange(next);
  }

  async function handleConfirm() {
    if (!slugMatches) return;
    setBusy(true);
    try {
      await onConfirm({ deleteAssetImages });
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
      onOpenChange={handleOpenChange}
      title={t("archive.dialogTitle")}
      icon="far fa-trash-alt"
      iconClassName="text-destructive"
      cancelLabel={tc("cancel")}
      confirmLabel={t("archive.dialogConfirm")}
      confirmDisabled={!slugMatches}
      confirmBusy={busy}
      onConfirm={handleConfirm}
    >
      <M3DialogWarningBanner>
        <Trans
          i18nKey="archive.dialogWarning"
          ns="projects"
          values={{ name: projectName, slug: projectSlug }}
          components={{
            strong: <strong />,
            code: <code />,
          }}
        />
      </M3DialogWarningBanner>

      <div className="flex items-start gap-3 rounded-[var(--radius-md)] border border-[var(--outline-variant)] bg-[var(--surface-container-high)] p-4">
        <Checkbox
          id="archive-delete-asset-images"
          checked={deleteAssetImages}
          onCheckedChange={(v) => setDeleteAssetImages(v === true)}
          className="mt-0.5"
        />
        <Label htmlFor="archive-delete-asset-images" className="flex cursor-pointer flex-col gap-1 font-normal">
          <span className="text-sm font-medium text-foreground">{t("archive.deleteAssetImagesLabel")}</span>
          <span className="text-xs leading-relaxed text-muted-foreground">
            {t("archive.deleteAssetImagesHint")}
          </span>
        </Label>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="archive-confirm-slug" className="text-sm font-medium text-foreground">
          {t("archive.typeSlugToConfirm", { slug: projectSlug })}
        </Label>
        <Input
          id="archive-confirm-slug"
          placeholder={projectSlug}
          value={confirmSlug}
          autoComplete="off"
          data-1p-ignore
          data-lpignore="true"
          className="h-10 shadow-none"
          onChange={(e) => setConfirmSlug(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter" && slugMatches && !busy) void handleConfirm();
          }}
        />
      </div>
    </RoboflowConfirmDialog>
  );
}
