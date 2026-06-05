import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { DropdownMenu, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { MotionRippleLayer } from "@/components/ui/motion/MotionRippleLayer";
import { MotionStateLayer } from "@/components/ui/motion/MotionStateLayer";
import { useMotionPressable } from "@/components/ui/motion/useMotionPressable";
import {
  motionPressScaleClass,
  motionRippleContainerClass,
  motionSurfaceStateLayerClass,
} from "@/components/ui/motion/motion-presets";
import { cn } from "@/lib/utils";
import { isPathPrefixActive } from "./isPathPrefixActive";
import { ShellListMenuItem } from "./ShellListMenuItem";
import { ShellMenuDivider, ShellMenuPanel, ShellMenuSectionTitle } from "./ShellMenuPanel";
import { ShellNavTooltip } from "./ShellNavRailUi";
import {
  shellNavItemIconClass,
  shellNavItemLabelClass,
  shellNavLinkClass,
  shellNavTrailingIconClass,
} from "./shellNavLinkClass";
import type { NavSubItemConfig } from "./shellNavConfig";

type NavSubItemWithLabel = NavSubItemConfig & { label: string };

function isSubItemActive(
  item: NavSubItemConfig,
  pathname: string,
  search: string,
): boolean {
  const [path, query = ""] = item.to.split("?");
  if (pathname !== path) return false;
  const normalizedSearch = search.startsWith("?") ? search.slice(1) : search;
  if (!query) {
    return normalizedSearch === "" || normalizedSearch === "tab=my-models";
  }
  const expected = new URLSearchParams(query);
  const current = new URLSearchParams(normalizedSearch);
  if (expected.get("tab") === "my-models" || expected.get("tab") === "overview") {
    const currentTab = current.get("tab");
    const defaultTab = expected.get("tab")!;
    return !currentTab || currentTab === defaultTab;
  }
  for (const [key, value] of expected) {
    if (current.get(key) !== value) return false;
  }
  return true;
}

function isNavMenuActive(
  pathname: string,
  search: string,
  matchPaths: string[] | undefined,
  items: NavSubItemConfig[],
): boolean {
  if (matchPaths && isPathPrefixActive(pathname, matchPaths)) {
    return true;
  }
  return items.some((item) => isSubItemActive(item, pathname, search));
}

export function ShellNavMenuItem({
  label,
  icon,
  items,
  matchPaths,
  menuTitle,
  panelVariant = "compact",
}: {
  label: string;
  icon: string;
  items: NavSubItemWithLabel[];
  matchPaths?: string[];
  menuTitle?: string;
  panelVariant?: "wide" | "compact" | "account";
}) {
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const active = isNavMenuActive(
    location.pathname,
    location.search,
    matchPaths,
    items,
  );
  const {
    enabled: rippleEnabled,
    ripples,
    onPointerDown,
    onPointerUp,
    onPointerLeave,
    onPointerCancel,
    pressProps,
    color: rippleColor,
  } = useMotionPressable({ color: "var(--foreground)" });

  useEffect(() => {
    queueMicrotask(() => {
      setOpen(false);
    });
  }, [location.pathname, location.search]);

  return (
    <ShellNavTooltip label={label}>
      <DropdownMenu open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className={cn(
              shellNavLinkClass(active || open, "group"),
              motionRippleContainerClass,
              motionPressScaleClass,
            )}
            aria-haspopup="menu"
            aria-expanded={open}
            aria-label={label}
            {...pressProps}
            onPointerDown={onPointerDown}
            onPointerUp={onPointerUp}
            onPointerLeave={onPointerLeave}
            onPointerCancel={onPointerCancel}
          >
            <MotionStateLayer className={motionSurfaceStateLayerClass} />
            <i className={shellNavItemIconClass(icon)} aria-hidden />
            <span className={shellNavItemLabelClass}>{label}</span>
            <i
              className={cn(
                shellNavTrailingIconClass,
                "opacity-0 transition-opacity group-hover:opacity-100 group-data-[state=open]:opacity-100",
              )}
              aria-hidden
            />
            {rippleEnabled ? (
              <MotionRippleLayer ripples={ripples} color={rippleColor} />
            ) : null}
          </button>
        </DropdownMenuTrigger>
        <ShellMenuPanel anchor="right start" variant={panelVariant}>
          {menuTitle ? (
            <>
              <ShellMenuSectionTitle>{menuTitle}</ShellMenuSectionTitle>
              <ShellMenuDivider />
            </>
          ) : null}
          {items.map((item) => (
            <ShellListMenuItem
              key={item.to}
              to={item.to}
              icon={item.icon}
              label={item.label}
              active={isSubItemActive(item, location.pathname, location.search)}
            />
          ))}
        </ShellMenuPanel>
      </DropdownMenu>
    </ShellNavTooltip>
  );
}
