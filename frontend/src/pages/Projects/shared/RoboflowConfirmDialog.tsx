import type { ReactNode } from "react";
import {
  M3DialogBody,
  M3DialogFooter,
  M3DialogFrame,
  M3DialogHeader,
} from "@/components/dialogs/M3DialogShell";

export function RoboflowConfirmDialog({
  open,
  onOpenChange,
  title,
  icon = "far fa-trash-alt",
  iconClassName = "text-destructive",
  children,
  cancelLabel,
  confirmLabel,
  confirmDisabled,
  confirmBusy,
  confirmVariant = "destructive",
  singleButton = false,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  icon?: string;
  iconClassName?: string;
  children: ReactNode;
  cancelLabel: string;
  confirmLabel: string;
  confirmDisabled?: boolean;
  confirmBusy?: boolean;
  confirmVariant?: "destructive" | "default" | "tonal";
  singleButton?: boolean;
  onConfirm: () => void | Promise<void>;
}) {
  return (
    <M3DialogFrame
      open={open}
      onOpenChange={onOpenChange}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <M3DialogHeader
        title={title}
        icon={icon}
        iconClassName={iconClassName}
        closeLabel={cancelLabel}
        onClose={() => onOpenChange(false)}
      />
      <M3DialogBody>{children}</M3DialogBody>
      <M3DialogFooter
        cancelLabel={cancelLabel}
        confirmLabel={confirmLabel}
        confirmDisabled={confirmDisabled}
        confirmBusy={confirmBusy}
        confirmVariant={confirmVariant}
        singleButton={singleButton}
        onCancel={() => onOpenChange(false)}
        onConfirm={() => void onConfirm()}
      />
    </M3DialogFrame>
  );
}
