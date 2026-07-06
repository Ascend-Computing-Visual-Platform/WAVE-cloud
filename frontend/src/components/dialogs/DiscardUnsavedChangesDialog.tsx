import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";

export function DiscardUnsavedChangesDialog({
  open,
  onOpenChange,
  onDiscard,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDiscard: () => void;
}) {
  const { t } = useTranslation("workflows");
  const { t: tc } = useTranslation("common");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} className="flex max-w-xl flex-col gap-0 overflow-hidden p-0 sm:max-w-xl">
        <div className="flex items-center justify-between gap-3 px-6 py-5">
          <DialogTitle className="m-0 flex flex-1 items-center gap-3 pr-8 text-lg font-semibold text-foreground">
            <i className="far fa-triangle-exclamation text-muted-foreground" aria-hidden />
            {t("discardChanges.title")}
          </DialogTitle>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="shrink-0"
            aria-label={tc("close")}
            onClick={() => onOpenChange(false)}
          >
            <i className="far fa-times" aria-hidden />
          </Button>
        </div>

        <div className="flex flex-col gap-6 p-6 text-base text-muted-foreground">
          <p>{t("discardChanges.body")}</p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-4">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {t("discardChanges.keepEditing")}
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={() => {
              onDiscard();
              onOpenChange(false);
            }}
          >
            {t("discardChanges.discard")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
