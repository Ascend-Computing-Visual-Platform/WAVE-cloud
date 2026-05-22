import type { ReactNode } from "react";
import { DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { shellMenuIcon, shellMenuIconClass } from "./shellNavLinkClass";

type Anchor =
  | "bottom"
  | "bottom end"
  | "bottom start"
  | "left"
  | "left end"
  | "left start"
  | "right"
  | "right end"
  | "right start"
  | "top"
  | "top end"
  | "top start";

function anchorToPlacement(anchor: Anchor): {
  side: "top" | "right" | "bottom" | "left";
  align: "start" | "center" | "end";
} {
  const [sideRaw, alignRaw] = anchor.split(" ") as [string, string?];
  const side = (sideRaw === "bottom" || sideRaw === "left" || sideRaw === "right" || sideRaw === "top"
    ? sideRaw
    : "right") as "top" | "right" | "bottom" | "left";
  const align = alignRaw === "end" ? "end" : alignRaw === "start" ? "start" : "center";
  return { side, align };
}

export function ShellMenuPanel({
  children,
  anchor = "right start",
}: {
  children: ReactNode;
  anchor?: Anchor;
}) {
  const { side, align } = anchorToPlacement(anchor);
  return (
    <DropdownMenuContent
      side={side}
      align={align}
      sideOffset={8}
      className={cn(
        "menu-container z-[60] w-[15rem] min-w-[15rem] gap-0 rounded-[var(--radius-md)] border border-border bg-popover p-0 text-popover-foreground shadow-none ring-0",
      )}
    >
      {children}
    </DropdownMenuContent>
  );
}

/** Radix Item；子节点用 shellMenuRowClass（asChild 到 Link/button） */
export function ShellMenuAction({
  children,
  onSelect,
  asChild,
}: {
  children: ReactNode;
  onSelect?: () => void;
  asChild?: boolean;
}) {
  return (
    <DropdownMenuItem
      className="shell-menu-dropdown-item p-0 focus:bg-transparent data-[highlighted]:bg-transparent"
      onSelect={onSelect}
      asChild={asChild}
    >
      {children}
    </DropdownMenuItem>
  );
}

export function ShellMenuDivider() {
  return <div className="dividers" role="none" />;
}

export function ShellMenuHeading({
  children,
  icon,
}: {
  children: ReactNode;
  icon?: string;
}) {
  return (
    <div
      className="flex items-center gap-2 px-3 pt-2 pb-1 text-sm font-semibold text-foreground"
      role="none"
    >
      {icon ? (
        <i className={cn(shellMenuIcon(icon), shellMenuIconClass(), "opacity-70")} aria-hidden />
      ) : null}
      <span className="min-w-0 flex-1 truncate">{children}</span>
    </div>
  );
}

export function ShellMenuSectionTitle({ children }: { children: ReactNode }) {
  return (
    <div
      className="pointer-events-none px-3 py-2 pb-1 text-xs font-semibold text-foreground"
      role="none"
    >
      {children}
    </div>
  );
}
