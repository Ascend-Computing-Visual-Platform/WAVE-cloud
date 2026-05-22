import { cn } from "@/lib/utils";

export const shellNavLinkClass = (isActive: boolean, extra?: string) =>
  cn(
    "flex w-full items-center gap-3 rounded-full px-4 py-2.5 text-sm font-medium no-underline transition-colors",
    "text-muted-foreground hover:bg-[var(--state-hover)] hover:text-foreground",
    isActive && "bg-sidebar-accent text-sidebar-accent-foreground",
    extra,
  );
