import { cn } from "@/lib/utils";

/** M3 药丸圆角（与 `button-variants` 的 `rounded-full` / `--radius-full` 一致） */
export const shellPillRadiusClass = "rounded-[var(--menu-list-item-radius)]";

/** 弹出菜单等：统一用 FA6 Free Solid，避免 far 缺字导致图标空白 */export function shellMenuIcon(icon: string): string {
  const t = icon.trim();
  if (/\bfa-(solid|regular|brands)\b/.test(t) || /^fas\s|^far\s|^fab\s/.test(t)) {
    return t;
  }
  const name = t.startsWith("fa-") ? t : `fa-${t}`;
  return `fa-solid ${name}`;
}

export const shellNavLinkClass = (isActive: boolean, extra?: string) =>
  cn(
    "flex w-full items-center gap-3 px-4 py-2.5 text-sm font-medium no-underline transition-colors",
    shellPillRadiusClass,
    "text-muted-foreground hover:bg-[var(--state-hover)] hover:text-foreground",
    isActive && "bg-sidebar-accent text-sidebar-accent-foreground",
    extra,
  );

const shellListItemBase = cn(
  "relative my-0.5 box-border flex w-full min-w-0 max-w-full cursor-pointer items-center gap-3 border-0 px-4 py-2.5 text-left text-sm font-medium no-underline shadow-none transition-[background-color,color] duration-200 outline-none",
  shellPillRadiusClass,
);

/** 壳层列表药丸项（随 :root / .dark 的 --menu-list-* 切换明暗） */
export function shellListItemClass(options?: {
  active?: boolean;
  disabled?: boolean;
  danger?: boolean;
  className?: string;
}) {
  const { active, disabled, danger, className } = options ?? {};
  return cn(
    shellListItemBase,
    "bg-transparent text-[var(--menu-list-item-fg)]",
    "hover:bg-[var(--menu-list-item-hover-bg)] hover:text-[var(--menu-list-item-hover-fg)]",
    "hover:[&_i]:text-[var(--menu-list-item-hover-fg)]",
    "focus-visible:bg-[var(--menu-list-item-hover-bg)] focus-visible:text-[var(--menu-list-item-hover-fg)]",
    "focus-visible:[&_i]:text-[var(--menu-list-item-hover-fg)]",
    "focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring",
    "active:bg-[var(--menu-list-item-pressed-bg)]",
    active &&
      "bg-[var(--menu-list-item-active-bg)] text-[var(--menu-list-item-active-fg)] hover:bg-[var(--menu-list-item-active-bg)] hover:text-[var(--menu-list-item-active-fg)] focus-visible:bg-[var(--menu-list-item-active-bg)] [&_i]:text-[var(--menu-list-item-active-fg)]",
    disabled && "pointer-events-none opacity-[0.38]",
    danger &&
      "text-destructive hover:bg-destructive/10 hover:text-destructive focus-visible:bg-destructive/10 [&_i]:text-destructive",
    className,
  );
}

/** @deprecated 使用 shellListItemClass */
export const shellMenuRowClass = shellListItemClass;

export const shellMenuIconClass = (danger?: boolean) =>
  cn(
    "fa-fw w-5 shrink-0 text-center text-base not-italic leading-none text-[var(--menu-list-item-icon)]",
    danger && "!text-destructive",
  );

/** 工作区切换器（多行元数据 + 可选勾选） */
export function workspaceSwitcherItemClass(selected: boolean) {
  return cn(
    shellListItemBase,
    "block py-2.5",
    selected
      ? "bg-[var(--menu-list-item-active-bg)] text-[var(--menu-list-item-active-fg)] hover:bg-[var(--menu-list-item-active-bg)] focus-visible:bg-[var(--menu-list-item-active-bg)]"
      : "bg-transparent text-[var(--menu-list-item-fg)] hover:bg-[var(--menu-list-item-hover-bg)] hover:text-[var(--menu-list-item-hover-fg)] focus-visible:bg-[var(--menu-list-item-hover-bg)]",
    "active:bg-[var(--menu-list-item-pressed-bg)]",
  );
}

export const workspaceSwitcherTitleClass = (selected: boolean) =>
  cn(
    "block truncate pr-8 text-sm",
    selected
      ? "font-medium text-[var(--menu-list-item-active-fg)]"
      : "font-normal text-[var(--menu-list-item-fg)]",
  );

export const workspaceSwitcherMetaClass =
  "mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-[var(--menu-list-item-meta-fg)]";
