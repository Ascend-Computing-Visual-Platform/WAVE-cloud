import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export function RenameProjectDialog({
  open,
  onOpenChange,
  currentName,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentName: string;
  onSubmit: (newName: string) => void;
}) {
  const { t } = useTranslation("projects");
  const { t: tc } = useTranslation("common");
  const [draft, setDraft] = useState(currentName);

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) setDraft(currentName);
    onOpenChange(nextOpen);
  };

  const handleSubmit = () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    onSubmit(trimmed);
    handleOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        showCloseButton={false}
        className={cn(
          "gap-0 overflow-hidden p-0 sm:max-w-xl",
          "rounded-[var(--radius-lg)] border-[var(--outline-variant)] bg-card shadow-xl",
        )}
      >
        <div className="flex items-center justify-between gap-3 border-b border-[var(--outline-variant)] px-6 py-5">
          <DialogTitle className="m-0 flex flex-1 items-center gap-3 pr-6 text-lg font-semibold text-foreground">
            <i className="far fa-pencil text-muted-foreground" aria-hidden />
            <span className="flex-1">{t("renameDialog.title")}</span>
          </DialogTitle>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className="size-6 shrink-0 rounded-full text-muted-foreground shadow-none hover:bg-red-500/10 hover:text-red-500"
            aria-label={tc("close")}
            onClick={() => handleOpenChange(false)}
          >
            <i className="fal fa-times" aria-hidden />
          </Button>
        </div>

        <div className="flex flex-col gap-6 p-6 text-base">
          <div className="flex flex-col gap-2">
            <label htmlFor="rename-project-name" className="text-sm font-medium text-foreground">
              {t("renameDialog.fieldLabel")}
            </label>
            <Input
              id="rename-project-name"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              className="h-10 shadow-none"
              onKeyDown={(e) => {
                if (e.key === "Enter") handleSubmit();
              }}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--outline-variant)] px-6 py-4">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="rounded-[var(--radius-sm)] shadow-none"
            onClick={() => handleOpenChange(false)}
          >
            {tc("cancel")}
          </Button>
          <Button
            type="button"
            size="sm"
            className="rounded-[var(--radius-sm)] px-6 shadow-none"
            disabled={!draft.trim()}
            onClick={handleSubmit}
          >
            {tc("save")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
