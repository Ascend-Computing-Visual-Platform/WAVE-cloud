import type { ReactElement, ReactNode } from "react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useShellNavStore } from "@/stores/shellNavStore";
import { shellNavRailItemClass, shellNavRailSlotClass } from "./shellNavLinkClass";

const shellNavTooltipContentClass =
  "rounded-[var(--radius-sm)] border border-[var(--outline-variant)] bg-[var(--surface-container-high)] px-3 py-1.5 text-xs font-medium text-foreground shadow-md";

export function ShellNavTooltipProvider({ children }: { children: ReactNode }) {
  return (
    <TooltipProvider delayDuration={300} skipDelayDuration={0}>
      {children}
    </TooltipProvider>
  );
}

export function ShellNavTooltip({
  label,
  children,
}: {
  label: string;
  children: ReactElement;
}) {
  const collapsed = useShellNavStore((s) => s.collapsed);
  if (!collapsed) return children;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div className={shellNavRailSlotClass}>{children}</div>
      </TooltipTrigger>
      <TooltipContent side="right" sideOffset={8} hideArrow className={shellNavTooltipContentClass}>
        {label}
      </TooltipContent>
    </Tooltip>
  );
}

export function ShellNavCollapseToggle({ className }: { className?: string }) {
  const collapsed = useShellNavStore((s) => s.collapsed);
  const toggleCollapsed = useShellNavStore((s) => s.toggleCollapsed);
  const label = collapsed ? "展开导航" : "收起导航";

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          className={cn(
            collapsed
              ? shellNavRailItemClass(false)
              : "flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-[var(--state-hover)] hover:text-foreground",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--sidebar)]",
            className,
          )}
          onClick={toggleCollapsed}
          aria-label={label}
          aria-expanded={!collapsed}
        >
          <i
            className={cn("far text-sm", collapsed ? "fa-chevron-right" : "fa-chevron-left")}
            aria-hidden
          />
        </button>
      </TooltipTrigger>
      <TooltipContent side="right" sideOffset={8} hideArrow className={shellNavTooltipContentClass}>
        {label}
      </TooltipContent>
    </Tooltip>
  );
}
