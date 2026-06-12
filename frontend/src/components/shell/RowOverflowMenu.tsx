import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ShellListMenuItem } from "@/components/shell/ShellListMenuItem";
import { ShellMenuDivider, ShellMenuPanel } from "@/components/shell/ShellMenuPanel";
import { rowMenuPanelClass } from "@/components/shell/rowMenuPanelClass";
import { cn } from "@/lib/utils";

export type RowOverflowMenuItem = {
  icon: string;
  label: string;
  onClick: () => void;
  danger?: boolean;
};

export type RowOverflowMenuEntry = RowOverflowMenuItem | { type: "divider" };

export function RowOverflowMenu({
  ariaLabel,
  items,
  panelClassName,
  children,
}: {
  ariaLabel: string;
  items: RowOverflowMenuEntry[];
  panelClassName?: string;
  children?: ReactNode;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {children ?? (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="text-muted-foreground shadow-none hover:border-border hover:bg-[var(--state-hover)]"
            aria-label={ariaLabel}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          >
            <i className="fas fa-ellipsis-vertical fa-fw text-sm" aria-hidden />
          </Button>
        )}
      </DropdownMenuTrigger>
      <ShellMenuPanel
        anchor="bottom end"
        variant="compact"
        className={cn(rowMenuPanelClass, panelClassName)}
      >
        {items.map((item, i) => {
          if ("type" in item && item.type === "divider") {
            return <ShellMenuDivider key={`divider-${i}`} />;
          }
          const menuItem = item as RowOverflowMenuItem;
          return (
            <ShellListMenuItem
              key={menuItem.label}
              icon={menuItem.icon}
              label={menuItem.label}
              danger={menuItem.danger}
              onClick={menuItem.onClick}
            />
          );
        })}
      </ShellMenuPanel>
    </DropdownMenu>
  );
}
