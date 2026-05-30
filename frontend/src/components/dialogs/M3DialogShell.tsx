import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import "./m3-dialog.css";

const dialogFrameClass =
  "gap-0 overflow-hidden p-0 rounded-[var(--radius-lg)] border-[var(--outline-variant)] bg-card shadow-xl";

export function M3DialogFrame({
  open,
  onOpenChange,
  children,
  className,
  maxWidthClass = "sm:max-w-lg",
  onKeyDown,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
  className?: string;
  maxWidthClass?: string;
  onKeyDown?: (e: React.KeyboardEvent) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className={cn(dialogFrameClass, maxWidthClass, className)}
        onKeyDown={onKeyDown}
      >
        {children}
      </DialogContent>
    </Dialog>
  );
}

export function M3DialogHeader({
  title,
  icon = "far fa-circle-info",
  iconClassName,
  onClose,
  closeLabel,
}: {
  title: ReactNode;
  icon?: string;
  iconClassName?: string;
  onClose: () => void;
  closeLabel: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-[var(--outline-variant)] px-6 py-5">
      <DialogTitle className="m-0 flex flex-1 items-center gap-3 pr-6 text-lg font-semibold text-foreground">
        <span
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface-container-high)]",
            iconClassName,
          )}
          aria-hidden
        >
          <i className={cn(icon, "text-base")} />
        </span>
        <span className="min-w-0 flex-1">{title}</span>
      </DialogTitle>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        className="size-8 shrink-0 rounded-full text-muted-foreground shadow-none hover:bg-[var(--state-hover)]"
        aria-label={closeLabel}
        onClick={onClose}
      >
        <i className="far fa-times" aria-hidden />
      </Button>
    </div>
  );
}

export function M3DialogBody({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("flex flex-col gap-4 p-6", className)}>{children}</div>;
}

export function M3DialogFooter({
  cancelLabel,
  confirmLabel,
  onCancel,
  onConfirm,
  confirmDisabled,
  confirmBusy,
  confirmVariant = "destructive",
  singleButton = false,
}: {
  cancelLabel: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
  confirmDisabled?: boolean;
  confirmBusy?: boolean;
  confirmVariant?: "destructive" | "default" | "tonal";
  singleButton?: boolean;
}) {
  if (singleButton) {
    return (
      <div className="flex justify-end border-t border-[var(--outline-variant)] px-6 py-4">
        <Button
          type="button"
          size="sm"
          className="rounded-[var(--radius-full)] px-6 shadow-none"
          onClick={onConfirm}
        >
          {confirmLabel}
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--outline-variant)] px-6 py-4">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="rounded-[var(--radius-full)] shadow-none"
        disabled={confirmBusy}
        onClick={onCancel}
      >
        {cancelLabel}
      </Button>
      <Button
        type="button"
        variant={confirmVariant === "destructive" ? "destructive" : confirmVariant === "tonal" ? "tonal" : "default"}
        size="sm"
        className="rounded-[var(--radius-full)] px-6 shadow-none"
        disabled={confirmDisabled || confirmBusy}
        aria-busy={confirmBusy}
        onClick={onConfirm}
      >
        {confirmLabel}
      </Button>
    </div>
  );
}

export function M3DialogWarningBanner({ children }: { children: ReactNode }) {
  return (
    <div className="m3-dialog-warning-banner">
      <i className="fas fa-exclamation-triangle m3-dialog-warning-banner__icon" aria-hidden />
      <div className="m3-dialog-warning-banner__content">{children}</div>
    </div>
  );
}

export function M3DialogInfoBanner({ children }: { children: ReactNode }) {
  return (
    <div className="flex gap-3 rounded-[var(--radius-md)] border border-[var(--outline-variant)] bg-[var(--surface-container-high)] px-4 py-3">
      <i className="fas fa-info-circle mt-0.5 shrink-0 text-primary" aria-hidden />
      <div className="min-w-0 text-sm leading-relaxed text-foreground">{children}</div>
    </div>
  );
}

export function M3DialogTargetBox({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{label}</span>
      <div className="rounded-[var(--radius-sm)] border border-[var(--outline-variant)] bg-[var(--surface-container-high)] px-3 py-2 text-sm font-medium text-foreground">
        {value}
      </div>
    </div>
  );
}
