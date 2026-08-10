import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

/** 跨模块 M3 表面与排版（对齐 tokens.css / docs/ui.md） */
export const m3 = {
  outline: "border-[var(--outline-variant)]",
  card: "overflow-hidden rounded-xl border border-white/[0.06] bg-[var(--surface-container)] shadow-none",
  surfaceHigh: "bg-[var(--surface-container-high)]",
  titleMd: "text-2xl font-semibold tracking-tight text-foreground",
  titleSm: "text-lg font-medium text-foreground",
  /** 表单字段标签（M3 Title Small） */
  fieldLabel: "text-sm font-medium text-foreground",
  label: "text-xs font-medium uppercase tracking-wide text-muted-foreground",
  body: "mt-1 max-w-2xl text-sm text-muted-foreground",
} as const;

/** M3 按钮交互态（悬停 / 聚焦 / 禁用），各 variant 共用。 */
export const m3ButtonInteractiveClassName = cn(
  "cursor-pointer transition-colors outline-none select-none",
  "focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20",
  "disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50",
  "[&_svg]:pointer-events-none [&_svg]:shrink-0",
);

/**
 * Material Design 3 按钮 class（`m3ButtonVariants`）。
 * - 可点击按钮请用 `@/components/ui/button`（药丸）；`M3Button` 为其兼容封装。
 * - `m3ButtonOutlinedClassName` / `m3SelectTriggerClassName`：与 `Button` 一致的药丸壳层。
 */
export const m3ButtonVariants = cva(
  cn(
    "inline-flex shrink-0 items-center justify-center gap-2 font-medium shadow-none",
    m3ButtonInteractiveClassName,
  ),
  {
    variants: {
      variant: {
        outlined: cn(
          "border bg-background border-[var(--outline-variant)] text-foreground",
          "hover:bg-[var(--state-hover)]",
        ),
        filled: cn(
          "border border-transparent bg-primary text-primary-foreground",
          "hover:bg-[var(--primary-interactive-hover)] active:bg-[var(--primary-interactive-active)]",
        ),
        tonal: cn(
          "border border-transparent bg-secondary text-secondary-foreground",
          "hover:bg-[var(--secondary-interactive-hover)] active:bg-[var(--secondary-interactive-active)]",
        ),
        text: cn(
          "border border-transparent bg-transparent text-primary",
          "hover:bg-[var(--state-hover)] active:bg-[var(--state-pressed)]",
        ),
      },
      size: {
        default: "h-9 px-3 text-sm",
        compact: "h-7 gap-1 px-2 text-xs [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 gap-1.5 px-3 text-xs [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-10 gap-2 px-4 text-sm",
        icon: "size-9 px-0 [&_svg:not([class*='size-'])]:size-4",
        "icon-sm": "size-8 px-0 [&_svg:not([class*='size-'])]:size-3.5",
      },
      shape: {
        /** @deprecated 与 `pill` 相同，保留兼容 */
        rounded: "rounded-full",
        pill: "rounded-full",
      },
    },
    defaultVariants: {
      variant: "outlined",
      size: "default",
      shape: "pill",
    },
  },
);

export type M3ButtonVariantProps = VariantProps<typeof m3ButtonVariants>;

/**
 * 全局状态徽章（status badge）— 对应 docs/ui.md §8。
 * 基础壳：`rounded-full px-2.5 py-0.5 text-[11px] font-medium`。
 * `tone` 为可选着色，未传则仅为基础壳（颜色由调用方叠加）。
 */
export type M3StatusTone =
  | "primary"
  | "neutral"
  | "amber"
  | "blue"
  | "emerald"
  | "destructive";

export const statusBadgeBaseClass =
  "inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium";

export function statusBadgeClass(tone: M3StatusTone = "neutral"): string {
  const tones: Record<M3StatusTone, string> = {
    primary: "bg-primary/10 text-primary",
    neutral: "bg-[var(--surface-container-high)] text-muted-foreground",
    amber: "bg-amber-500/15 text-amber-400",
    blue: "bg-blue-500/15 text-blue-400",
    emerald: "bg-emerald-500/15 text-emerald-400",
    destructive: "bg-destructive/10 text-destructive",
  };
  return cn(statusBadgeBaseClass, tones[tone]);
}

/** 全局图标框（icon frame / icon tile）— 对应 docs/ui.md §2.3 */
export function iconFrameClass(
  variant: "accent" | "neutral" | "destructive" = "neutral",
  size: "sm" | "md" | "lg" = "md",
): string {
  const sizes = { sm: "size-8", md: "size-10", lg: "size-12" } as const;
  const tones = {
    accent: "bg-primary/10 text-primary",
    neutral: "bg-[var(--surface-container-high)]",
    destructive: "bg-destructive/10 text-destructive",
  } as const;
  return cn(
    "flex shrink-0 items-center justify-center rounded-full",
    sizes[size],
    tones[variant],
  );
}

/** 全局空状态容器（对应 docs/ui.md §2.5） */
export const emptyStateClass = cn(
  "flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-white/[0.08] bg-[var(--surface-container)]/40 px-6 py-12 text-center",
);

/** 全局危险区（Danger Zone）卡片 — 对应 docs/ui.md §2.7 */
export const dangerZoneCardClass = cn(
  "flex flex-col gap-4 rounded-xl border-2 border-destructive/20 bg-destructive/5 p-5",
);

/** 全局危险区小节标签 */
export const dangerZoneHeadingClass =
  "text-xs font-semibold uppercase tracking-wide text-destructive";

/** 区块标题（对应 docs/ui.md §2.2） */
export const sectionTitleClass = "text-base font-semibold text-foreground";

/** 危险描边按钮（outline destructive），对应 docs/ui.md §2.8 */
export const destructiveOutlineButtonClass =
  "gap-2 border-destructive/35 text-destructive hover:bg-destructive/10 hover:text-destructive";

/** 卡片配方（带 padding），对应 docs/ui.md §2.3 */
export const cardClass = cn(
  "rounded-xl border border-white/[0.06] bg-[var(--surface-container)] p-5 shadow-none",
);

/** 卡片悬浮态（hover 边框加深） */
export const cardHoverClass = "transition-colors hover:border-white/[0.12]";


/** Outlined 工具栏按钮（如「以图搜图」）— 纯 className 复用 */
export const m3ButtonOutlinedClassName = m3ButtonVariants({
  variant: "outlined",
  size: "default",
  shape: "pill",
});

/**
 * Outlined 控件壳层（Select 触发器、Outlined 按钮共用）。
 * 与 `m3ButtonOutlinedClassName` 相同，保留为语义化别名。
 */
export const m3ButtonControlShellClassName = m3ButtonOutlinedClassName;

export {
  inputClassName as m3InputClassName,
} from "@/components/ui/input/inputVariants";

/** 工具栏控件壳层样式（输入框等） */
export const m3ToolbarInputClassName = [
  "h-9 min-w-0 rounded-full border border-[var(--outline-variant)] bg-background px-3 text-sm shadow-none transition-colors outline-none",
  "placeholder:text-muted-foreground",
  "focus-visible:border-2 focus-visible:border-primary",
  "disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-38",
].join(" ");

/** M3 紧凑分段控件轨道 */
export const m3SegmentedTrackClassName = cn(
  "inline-flex max-w-full gap-0.5 rounded-[var(--radius-full)] bg-[var(--surface-container-highest)] p-0.5",
);

/** M3 分段项默认态 */
export const m3SegmentedItemClassName = cn(
  "rounded-[var(--radius-full)] px-2.5 py-1 text-xs font-medium tracking-wide text-[var(--menu-list-item-fg)] transition-[background-color,color] duration-200 hover:bg-[var(--state-hover)]",
);

/** M3 分段项选中态 */
export const m3SegmentedItemActiveClassName = cn(
  "bg-secondary text-secondary-foreground shadow-none hover:bg-secondary",
);

/** M3 outlined select trigger (Font Awesome chevron; hide default Lucide icon). */
export const m3SelectTriggerClassName = cn(
  m3ButtonControlShellClassName,
  "h-10 rounded-full px-3 text-sm",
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

/** M3 表面上的 DataGrid 样式（对齐 docs/ui.md，无 elevation） */
export const m3Grid = {
  root: "flex w-full flex-col overflow-hidden rounded-xl border border-white/[0.06] bg-[var(--surface-container)] shadow-none",
  main: "relative w-full min-h-0 flex-1",
  columnHeaders:
    "sticky top-0 z-10 border-b border-white/[0.06] bg-[var(--surface-container-high)]",
  columnHeader:
    "px-3 py-2.5 text-left text-[11px] font-medium tracking-wide text-foreground",
  columnHeaderAlignCenter: "text-center",
  columnHeaderAlignRight: "text-right",
  row: "transition-colors last:border-b-0",
  rowInteractive: "cursor-pointer hover:bg-[var(--state-hover)]",
  rowSelected: "bg-[var(--menu-list-item-active-bg)]",
  cell: "px-3 py-2.5 align-middle text-sm text-foreground",
  cellAlignCenter: "text-center",
  cellAlignRight: "text-right",
  footer:
    "flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] bg-[var(--surface-container)] px-3 py-2 text-sm text-muted-foreground",
  overlay: "absolute inset-0 z-20 flex items-center justify-center bg-[var(--surface-container)]/80",
  empty: "px-4 py-12 text-center text-sm text-muted-foreground",
} as const;
