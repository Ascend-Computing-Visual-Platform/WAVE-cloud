import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

/** 跨模块 M3 表面与排版（对齐 tokens.css / docs/ui.md） */
export const m3 = {
  outline: "border-[var(--outline-variant)]",
  card: "overflow-hidden rounded-[var(--radius-lg)] bg-[var(--surface-container)] shadow-none",
  panel:
    "rounded-[var(--radius-lg)] bg-[var(--surface-container-high)] shadow-none",
  surfaceHigh: "bg-[var(--surface-container-high)]",
  surfaceHighest: "bg-[var(--surface-container-highest)]",
  surfaceContainer: "bg-[var(--surface-container)]",
  surfaceContainerLow: "bg-[var(--surface-container-low)]",
  titleLg: "text-2xl font-semibold tracking-tight text-foreground",
  titleMd: "text-2xl font-semibold tracking-tight text-foreground",
  titleSm: "text-lg font-medium text-foreground",
  /** 表单字段标签（M3 Title Small） */
  fieldLabel: "text-sm font-medium text-foreground",
  label: "text-xs font-medium uppercase tracking-wide text-muted-foreground",
  body: "text-sm text-muted-foreground leading-relaxed",
  bodyEmphasis: "text-sm text-foreground leading-relaxed",
  link: "font-medium text-primary underline-offset-4 transition-colors hover:text-primary/90 hover:underline",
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

/** Outlined 工具栏按钮（如「以图搜图」）— 纯 className 复用 */
export const m3ButtonOutlinedClassName = m3ButtonVariants({
  variant: "outlined",
  size: "default",
  shape: "pill",
});

/**
 * Outlined 控件壳层（Select 触发器、Outlined 按钮共用）。
 * Select 在此基础上追加 `justify-between`、`min-w-*` 等。
 */
export const m3ButtonControlShellClassName = m3ButtonOutlinedClassName;

export {
  inputClassName as m3InputClassName,
  inputClassName as m3OutlinedInputClassName,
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
  "h-9 rounded-full px-3 text-sm",
  "min-w-[7.5rem] justify-between",
  "[&>svg.lucide-chevron-down]:hidden",
);

export const m3SelectContentClassName = cn(
  "min-w-[var(--radix-select-trigger-width)] rounded-[var(--radius-md)] bg-[var(--surface-container-highest)] p-1 shadow-none",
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

/** M3 表面上的 DataGrid 样式（色调分层，无 outer border） */
export const m3Grid = {
  root: "flex w-full flex-col overflow-hidden rounded-[var(--radius-lg)] bg-[var(--surface-container)] shadow-none",
  main: "relative w-full min-h-0 flex-1",
  columnHeaders:
    "sticky top-0 z-10 border-b border-[var(--divider)] bg-[var(--surface-container-high)]",
  columnHeader:
    "px-3 py-2.5 text-left text-[11px] font-medium tracking-wide text-foreground",
  columnHeaderAlignCenter: "text-center",
  columnHeaderAlignRight: "text-right",
  row: "border-b border-[var(--divider)] transition-colors last:border-b-0",
  rowInteractive: "cursor-pointer hover:bg-[var(--state-hover)]",
  rowSelected: "bg-[var(--menu-list-item-active-bg)]",
  cell: "px-3 py-2.5 align-middle text-sm text-foreground",
  cellAlignCenter: "text-center",
  cellAlignRight: "text-right",
  footer:
    "flex flex-wrap items-center justify-between gap-3 border-t border-[var(--divider)] bg-[var(--surface-container)] px-3 py-2 text-sm text-muted-foreground",
  overlay: "absolute inset-0 z-20 flex items-center justify-center bg-[var(--surface-container)]/80",
  empty: "px-4 py-12 text-center text-sm text-muted-foreground",
} as const;
