import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  M3DialogBody,
  M3DialogFooter,
  M3DialogFrame,
  M3DialogHeader,
  M3DialogInfoBanner,
} from "@/components/dialogs/M3DialogShell";
import { cn } from "@/lib/utils";
import { isSiblingNameTaken } from "@/lib/siblingNameUtils";

export function CreateFolderDialog({
  open,
  onOpenChange,
  parentFolderName,
  siblingNames,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  parentFolderName?: string;
  siblingNames: readonly string[];
  onSubmit: (name: string) => Promise<void>;
}) {
  const { t } = useTranslation("projects");
  const { t: tc } = useTranslation("common");
  const [folderName, setFolderName] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const duplicate = useMemo(
    () => isSiblingNameTaken(folderName, siblingNames),
    [folderName, siblingNames],
  );

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setFolderName("");
      setError("");
      setSubmitting(false);
    }
    onOpenChange(nextOpen);
  };

  const handleSubmit = async () => {
    const trimmed = folderName.trim();
    if (!trimmed) {
      setError(t("folder.nameRequired"));
      return;
    }
    if (isSiblingNameTaken(trimmed, siblingNames)) {
      setError(t("folder.duplicateName"));
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit(trimmed);
      handleOpenChange(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : tc("loadFailed"));
    } finally {
      setSubmitting(false);
    }
  };

  const displayError =
    error || (duplicate && folderName.trim() ? t("folder.duplicateName") : "");

  return (
    <M3DialogFrame open={open} onOpenChange={handleOpenChange} maxWidthClass="sm:max-w-xl">
      <M3DialogHeader
        title={t("folder.createTitle")}
        icon="far fa-folder-plus"
        iconClassName="text-primary"
        closeLabel={tc("close")}
        onClose={() => handleOpenChange(false)}
      />
      <M3DialogBody className="gap-6">
        {parentFolderName ? (
          <M3DialogInfoBanner>
            {t("folder.nestedFolderHintPrefix")}
            <span className="font-semibold">{parentFolderName}</span>
            {t("folder.nestedFolderHintSuffix")}
          </M3DialogInfoBanner>
        ) : null}
        <div className="flex flex-col gap-2">
          <Label htmlFor="folder-name" className="text-sm font-medium text-foreground">
            {t("folder.nameLabel")} <span className="text-destructive">*</span>
          </Label>
          <Input
            id="folder-name"
            value={folderName}
            placeholder={t("folder.namePlaceholder")}
            className={cn("h-10 shadow-none", displayError && "border-destructive")}
            onChange={(e) => {
              setFolderName(e.target.value);
              if (error) setError("");
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") void handleSubmit();
            }}
          />
          {displayError ? (
            <p className="text-xs text-destructive">{displayError}</p>
          ) : null}
        </div>
      </M3DialogBody>
      <M3DialogFooter
        cancelLabel={tc("cancel")}
        confirmLabel={t("folder.createButton")}
        confirmVariant="default"
        confirmDisabled={!folderName.trim() || duplicate || submitting}
        confirmBusy={submitting}
        onCancel={() => handleOpenChange(false)}
        onConfirm={() => void handleSubmit()}
      />
    </M3DialogFrame>
  );
}
