import { useTranslation } from "react-i18next";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function NewConversationDialog({
  open,
  onOpenChange,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}) {
  const { t } = useTranslation("agent");
  const { t: tc } = useTranslation("common");

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent
        className={cn(
          "relative gap-6 sm:max-w-lg",
          "rounded-[var(--radius-xl)] bg-[var(--surface-container-highest)] p-6 text-foreground",
        )}
      >
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="absolute right-4 top-4 z-10 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
          aria-label={tc("close")}
          onClick={() => onOpenChange(false)}
        >
          <i className="far fa-times text-sm" aria-hidden />
        </Button>

        <AlertDialogHeader className="gap-4 pt-1 text-center sm:text-center">
          <div
            className="mx-auto flex size-12 shrink-0 items-center justify-center rounded-full bg-[var(--color-credits-bg)] text-[var(--color-credits-border)] ring-1 ring-[var(--color-credits-divider)]"
            aria-hidden
          >
            <i className="far fa-comment-slash text-lg" />
          </div>
          <AlertDialogTitle className="w-full text-center text-lg font-semibold text-foreground">
            {t("newConversation.title")}
          </AlertDialogTitle>
          <AlertDialogDescription className="max-w-md text-center text-base text-muted-foreground">
            {t("newConversation.description")}
          </AlertDialogDescription>
        </AlertDialogHeader>

        <AlertDialogFooter
          className={cn(
            "flex-row flex-wrap gap-2 border-0 bg-transparent p-0",
            "!-mx-0 !-mb-0 sm:justify-stretch",
          )}
        >
          <AlertDialogCancel variant="tonal" size="default" className="min-h-10 flex-1">
            {t("newConversation.keep")}
          </AlertDialogCancel>
          <AlertDialogAction
            size="default"
            className="min-h-10 flex-1"
            onClick={() => {
              onConfirm();
              onOpenChange(false);
            }}
          >
            {t("newConversation.confirm")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
