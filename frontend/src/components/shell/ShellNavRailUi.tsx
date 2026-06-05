import type { ReactElement, ReactNode } from "react";
import { createContext, useContext } from "react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { MotionRippleLayer } from "@/components/ui/motion/MotionRippleLayer";
import { MotionStateLayer } from "@/components/ui/motion/MotionStateLayer";
import { useMotionPressable } from "@/components/ui/motion/useMotionPressable";
import {
  motionPressScaleClass,
  motionRippleContainerClass,
  motionSurfaceStateLayerClass,
} from "@/components/ui/motion/motion-presets";
import { cn } from "@/lib/utils";
import { useShellNavStore } from "@/stores/shellNavStore";
import { shellNavRailSlotClass } from "./shellNavLinkClass";

const ShellNavCollapsedContext = createContext(false);

export function ShellNavCollapsedProvider({
  collapsed,
  children,
}: {
  collapsed: boolean;
  children: ReactNode;
}) {
  return (
    <ShellNavCollapsedContext.Provider value={collapsed}>{children}</ShellNavCollapsedContext.Provider>
  );
}

function useShellNavCollapsed() {
  return useContext(ShellNavCollapsedContext);
}

const shellNavTooltipContentClass =
  "rounded-[var(--radius-sm)] border border-[var(--outline-variant)] bg-[var(--surface-container-high)] px-3 py-1.5 text-xs font-medium text-foreground shadow-md";

export function ShellNavTooltipProvider({ children }: { children: ReactNode }) {
  return (
    <TooltipProvider delayDuration={300} skipDelayDuration={0}>
      {children}
    </TooltipProvider>
  );
}

/** 始终保留 slot 包裹层，避免收起/展开时整棵导航树 remount */
export function ShellNavTooltip({
  label,
  children,
}: {
  label: string;
  children: ReactElement;
}) {
  const collapsed = useShellNavCollapsed();

  return (
    <Tooltip delayDuration={collapsed ? 300 : 999999}>
      <TooltipTrigger asChild>
        <div className={shellNavRailSlotClass}>{children}</div>
      </TooltipTrigger>
      {collapsed ? (
        <TooltipContent
          side="right"
          sideOffset={8}
          hideArrow
          className={shellNavTooltipContentClass}
        >
          {label}
        </TooltipContent>
      ) : null}
    </Tooltip>
  );
}

export function ShellNavCollapseToggle({ className }: { className?: string }) {
  const collapsed = useShellNavCollapsed();
  const toggleCollapsed = useShellNavStore((s) => s.toggleCollapsed);
  const label = collapsed ? "展开导航" : "收起导航";
  const {
    enabled: rippleEnabled,
    ripples,
    onPointerDown,
    onPointerUp,
    onPointerLeave,
    onPointerCancel,
    pressProps,
    color: rippleColor,
  } = useMotionPressable({ color: "var(--foreground)", centered: true });

  return (
    <Tooltip delayDuration={300}>
      <TooltipTrigger asChild>
        <button
          type="button"
          className={cn(
            "shell-nav-collapse-toggle group/motion isolate flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:text-foreground",
            motionRippleContainerClass,
            motionPressScaleClass,
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--sidebar)]",
            className,
          )}
          onClick={toggleCollapsed}
          {...pressProps}
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          onPointerLeave={onPointerLeave}
          onPointerCancel={onPointerCancel}
          aria-label={label}
          aria-expanded={!collapsed}
        >
          <MotionStateLayer className={motionSurfaceStateLayerClass} />
          <i className="shell-nav-collapse-icon far fa-chevron-left text-sm" aria-hidden />
          {rippleEnabled ? (
            <MotionRippleLayer ripples={ripples} color={rippleColor} />
          ) : null}
        </button>
      </TooltipTrigger>
      <TooltipContent side="right" sideOffset={8} hideArrow className={shellNavTooltipContentClass}>
        {label}
      </TooltipContent>
    </Tooltip>
  );
}
