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
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} className="flex max-w-xl flex-col gap-0 overflow-hidden p-0 sm:max-w-xl">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="absolute right-5 top-5 z-50"
          aria-label="关闭"
          onClick={() => onOpenChange(false)}
        >
          <i className="far fa-times" aria-hidden />
        </Button>

        <div className="flex items-center justify-between gap-3 border-b border-border px-6 py-5">
          <DialogTitle className="m-0 flex flex-1 items-center gap-3 pr-8 text-lg font-semibold text-foreground">
            <i className="far fa-triangle-exclamation text-muted-foreground" aria-hidden />
            Discard Unsaved Changes?
          </DialogTitle>
        </div>

        <div className="flex flex-col gap-6 p-6 text-base text-muted-foreground">
          <p>
            Are you sure you want to discard your unsaved changes? This action cannot be
            undone and all modifications since your last save will be permanently lost.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-6 py-4">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Keep Editing
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={() => {
              onDiscard();
              onOpenChange(false);
            }}
          >
            Discard Changes
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
