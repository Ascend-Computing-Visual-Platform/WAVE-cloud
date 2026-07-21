import type { ReactNode } from "react";
import { DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { useIsMobile } from "@/hooks/useMediaQuery";
import { cn } from "@/lib/utils";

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
    : "right");
  const align = alignRaw === "end" ? "end" : alignRaw === "start" ? "start" : "center";
  return { side, align };
}

/** 侧栏 / 壳层统一大面板（flex 列：顶栏 + 列表体，无滚动条） */
export function ShellMenuPanel({
  children,
  anchor = "right start",
  variant = "wide",
  className,
}: {
  children: ReactNode;
  anchor?: Anchor;
  /** wide：侧栏标准列表；compact：页面内小菜单；account：账户弹出菜单（250px，贴侧栏右侧） */
  variant?: "wide" | "compact" | "account";
  className?: string;
}) {
  const isMobile = useIsMobile();
  const placement = anchorToPlacement(anchor);
  const side = isMobile ? "bottom" : placement.side;
  const align = isMobile ? "start" : placement.align;
  const isWide = variant === "wide";
  const isAccount = variant === "account";
  return (
    <DropdownMenuContent
      side={side}
      align={align}
      sideOffset={isAccount ? 16 : isMobile ? 6 : 8}
      collisionPadding={16}
      className={cn(
          "menu-container menu-container--shell flex flex-col border border-[var(--outline-variant)] bg-[var(--surface-container-highest)] text-foreground shadow-none rounded-[var(--radius-md)]",
        isAccount &&
          "menu-container--account z-50 w-[min(250px,calc(100vw-2rem))] max-w-[min(250px,calc(100vw-2rem))]",
        isWide &&
          "menu-container--wide z-50 w-[min(20rem,calc(100vw-2rem))] max-w-[min(20rem,calc(100vw-2rem))]",
        variant === "compact" &&
          "menu-container--compact z-[60] w-auto min-w-32 max-w-[min(16rem,calc(100vw-2rem))]",
        className,
      )}
    >
      {children}
    </DropdownMenuContent>
  );
}

export function ShellMenuPanelHeader({
  title,
  action,
  children,
}: {
  title?: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--outline-variant)] bg-transparent p-2 text-foreground">
      {children ? (
        <div className="min-w-0 flex-1 px-1">{children}</div>
      ) : (
        <span className="flex h-8 min-w-0 flex-1 items-center pl-2 text-xs font-medium text-muted-foreground">
          {title}
        </span>
      )}
      {action}
    </header>
  );
}

/** 列表区（flex 列，随内容增高，无 ScrollArea） */
export function ShellMenuScroll({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("menu-container__body flex min-w-0 flex-col gap-[2px]", className)}>
      {children}
    </div>
  );
}

/** 非壳层列表仍可用 Radix Item 包装（如 compact 菜单） */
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
      className="rounded-none p-0 focus:bg-transparent data-[highlighted]:bg-transparent"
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

export function ShellMenuSectionTitle({ children }: { children: ReactNode }) {
  return (
    <div
      className="pointer-events-none px-3 py-2 pb-1 text-xs font-semibold tracking-wide text-muted-foreground"
      role="none"
    >
      {children}
    </div>
  );
}
