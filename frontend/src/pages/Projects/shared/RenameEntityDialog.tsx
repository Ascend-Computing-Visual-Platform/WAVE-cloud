import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  M3DialogBody,
  M3DialogFooter,
  M3DialogFrame,
  M3DialogHeader,
} from "@/components/dialogs/M3DialogShell";

export function RenameEntityDialog({
  open,
  onOpenChange,
  currentName,
  onSubmit,
  titleKey,
  fieldLabelKey,
  inputId,
  iconClassName = "fa fa-edit",
  showCancel = false,
  submitLabelKey = "submit",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentName: string;
  onSubmit: (newName: string) => void;
  titleKey: string;
  fieldLabelKey: string;
  inputId: string;
  iconClassName?: string;
  showCancel?: boolean;
  submitLabelKey?: string;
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
    <M3DialogFrame
      open={open}
      onOpenChange={handleOpenChange}
      maxWidthClass="sm:max-w-xl"
    >
      <M3DialogHeader
        title={t(titleKey)}
        icon={cn(iconClassName, "text-muted-foreground")}
        iconClassName="bg-[var(--surface-container)]"
        onClose={() => handleOpenChange(false)}
        closeLabel={tc("close")}
      />

      <M3DialogBody>
        <div className="flex flex-col gap-2">
          <label htmlFor={inputId} className="text-sm font-medium text-foreground">
            {t(fieldLabelKey)}
          </label>
          <Input
            id={inputId}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            className="h-10 shadow-none"
            onKeyDown={(e) => {
              if (e.key === "Enter") handleSubmit();
            }}
          />
        </div>
      </M3DialogBody>

      <M3DialogFooter
        cancelLabel={tc("cancel")}
        confirmLabel={tc(submitLabelKey)}
        onCancel={() => handleOpenChange(false)}
        onConfirm={handleSubmit}
        confirmDisabled={!draft.trim()}
        confirmVariant="default"
        singleButton={!showCancel}
      />
    </M3DialogFrame>
  );
}
