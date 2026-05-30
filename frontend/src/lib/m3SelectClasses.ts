import { cn } from "@/lib/utils";

/** M3 outlined select trigger (Font Awesome chevron; hide default Lucide icon). */
export const m3SelectTriggerClassName = cn(
  "h-9 min-w-[7.5rem] gap-2 rounded-[var(--radius-sm)] border bg-background px-3 shadow-none",
  "border-[var(--outline-variant)]",
  "text-sm font-medium text-foreground",
  "hover:bg-[var(--state-hover)]",
  "focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20",
  "[&>svg.lucide-chevron-down]:hidden",
);

export const m3SelectContentClassName = cn(
  "min-w-[var(--radix-select-trigger-width)] rounded-[var(--radius-md)] border border-[var(--outline-variant)] bg-card p-1 shadow-md",
);

export const m3SelectItemClassName = cn(
  "cursor-pointer rounded-[var(--radius-sm)] py-2 pl-2 pr-8 text-sm",
  "focus:bg-[var(--state-hover)] focus:text-foreground",
);

export const m3SelectChevronClassName =
  "far fa-chevron-down pointer-events-none text-xs text-muted-foreground";
