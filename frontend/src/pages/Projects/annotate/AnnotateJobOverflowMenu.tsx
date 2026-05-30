import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ShellMenuPanel } from "@/components/shell/ShellMenuPanel";
import { rowMenuPanelClass } from "@/components/shell/rowMenuPanelClass";
import { cn } from "@/lib/utils";

export function closeAnnotateJobMenuThen(
  setMenuOpen: (open: boolean) => void,
  action: () => void,
) {
  setMenuOpen(false);
  window.setTimeout(action, 0);
}

export function AnnotateJobOverflowMenu({
  menuOpen,
  onMenuOpenChange,
  menuAriaLabel,
  iconClassName = "fa-fw fal fa-ellipsis-v",
  children,
}: {
  menuOpen: boolean;
  onMenuOpenChange: (open: boolean) => void;
  menuAriaLabel: string;
  iconClassName?: string;
  children: ReactNode;
}) {
  return (
    <DropdownMenu open={menuOpen} onOpenChange={onMenuOpenChange}>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          className="rounded-full shadow-none hover:border-[var(--outline-variant)] hover:bg-[var(--state-hover)]"
          aria-label={menuAriaLabel}
          onClick={(e) => e.stopPropagation()}
        >
          <i className={cn(iconClassName, "text-muted-foreground")} aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <ShellMenuPanel
        anchor="bottom end"
        variant="compact"
        className={cn(rowMenuPanelClass, "!min-w-[10rem] !gap-0")}
      >
        {children}
      </ShellMenuPanel>
    </DropdownMenu>
  );
}
