import { Trans, useTranslation } from "react-i18next";
import {
  M3DialogBody,
  M3DialogFooter,
  M3DialogFrame,
  M3DialogHeader,
} from "@/components/dialogs/M3DialogShell";

export function UploadAllDuplicatesDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation("projects");
  const { t: tc } = useTranslation("common");
  const title = t("uploadPage.allDuplicatesTitle");

  return (
    <M3DialogFrame open={open} onOpenChange={onOpenChange} onKeyDown={(e) => e.stopPropagation()}>
      <M3DialogHeader
        title={title}
        icon="fas fa-triangle-exclamation"
        iconClassName="text-amber-600 dark:text-amber-400"
        closeLabel={tc("close")}
        onClose={() => onOpenChange(false)}
      />
      <M3DialogBody>
        <p className="text-sm leading-relaxed text-muted-foreground">
          <Trans
            i18nKey="uploadPage.allDuplicatesDesc"
            ns="projects"
            components={{ strong: <strong className="font-semibold text-foreground" /> }}
          />
        </p>
      </M3DialogBody>
      <M3DialogFooter
        cancelLabel={tc("cancel")}
        confirmLabel={t("uploadPage.tryAgain")}
        singleButton
        confirmVariant="default"
        onCancel={() => onOpenChange(false)}
        onConfirm={() => onOpenChange(false)}
      />
    </M3DialogFrame>
  );
}
