import { cn } from "@/lib/utils";
import { m3ButtonControlShellClassName } from "@/components/ui/m3-button/m3-button-variants";

/** M3 outlined select trigger (Font Awesome chevron; hide default Lucide icon). */
export const m3SelectTriggerClassName = cn(
  m3ButtonControlShellClassName,
  "h-9 px-3 text-sm",
  "rounded-[var(--radius-sm)]",
  "min-w-[7.5rem] justify-between",
  "[&>svg.lucide-chevron-down]:hidden",
);

export const m3SelectContentClassName = cn(
  "min-w-[var(--radix-select-trigger-width)] rounded-[var(--radius-md)] border border-[var(--outline-variant)] bg-card p-1 shadow-md",
);

export const m3SelectItemClassName = cn(
  "cursor-pointer rounded-[var(--radius-sm)] py-2 pl-2 pr-8 text-sm",
  "focus:bg-[var(--state-hover)] focus:text-foreground",
);

export const m3SelectTriggerCompactClassName = cn(
  "h-7 min-w-0 gap-1 px-2 text-xs",
);

export const m3SelectChevronClassName =
  "far fa-chevron-down pointer-events-none text-xs text-muted-foreground";
