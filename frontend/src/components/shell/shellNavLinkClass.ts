import { cn } from "@/lib/utils";

/** 弹出菜单等：统一用 FA6 Free Solid，避免 far 缺字导致图标空白 */
export function shellMenuIcon(icon: string): string {
  const t = icon.trim();
  if (/\bfa-(solid|regular|brands)\b/.test(t) || /^fas\s|^far\s|^fab\s/.test(t)) {
    return t;
  }
  const name = t.startsWith("fa-") ? t : `fa-${t}`;
  return `fa-solid ${name}`;
}

export const shellNavLinkClass = (isActive: boolean, extra?: string) =>
  cn(
    "flex w-full items-center gap-3 rounded-full px-4 py-2.5 text-sm font-medium no-underline transition-colors",
    "text-muted-foreground hover:bg-[var(--state-hover)] hover:text-foreground",
    isActive && "bg-sidebar-accent text-sidebar-accent-foreground",
    extra,
  );

/** Shell 弹出菜单行（Link / button / NavLink 直接挂此 class，配合 ShellMenuAction asChild） */
export function shellMenuRowClass(options?: {
  danger?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  const { danger, disabled, className } = options ?? {};
  return cn(
    "mx-1 box-border flex w-[calc(100%-0.5rem)] min-w-0 cursor-pointer items-center gap-2 rounded-[var(--radius-md)] border-0 bg-transparent px-3 py-2.5 text-sm leading-tight text-popover-foreground no-underline shadow-none transition-colors",
    "hover:bg-[var(--state-hover)] hover:text-foreground focus-visible:bg-[var(--state-hover)] focus-visible:text-foreground",
    "active:bg-[var(--state-pressed)] data-[highlighted]:bg-[var(--state-hover)] data-[highlighted]:text-foreground",
    danger && "text-destructive hover:bg-destructive/10 hover:text-destructive focus-visible:bg-destructive/10 focus-visible:text-destructive",
    disabled && "pointer-events-none opacity-50",
    className,
  );
}

export const shellMenuIconClass = (danger?: boolean) =>
  cn(
    "inline-flex size-4 min-w-4 shrink-0 items-center justify-center text-sm leading-none text-muted-foreground not-italic",
    danger && "text-destructive",
  );

/** 工作区切换器列表项 */
export function workspaceSwitcherItemClass(selected: boolean) {
  return cn(
    "relative my-0.5 block box-border w-full max-w-full cursor-pointer rounded-[var(--radius-md)] border-0 bg-transparent px-3 py-2.5 text-left shadow-none transition-colors",
    "hover:bg-[var(--state-hover)] focus-visible:bg-[var(--state-hover)] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring",
    "active:bg-[var(--state-pressed)]",
    selected && "bg-secondary hover:bg-secondary focus-visible:bg-secondary",
  );
}
