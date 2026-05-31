/**
 * M3 样式工具集（合并自 m3SurfaceClasses / m3DataGridClasses / m3ButtonClasses /
 * m3InputClasses / m3SelectClasses / m3SegmentedClasses / m3ToolbarClasses）
 *
 * 所有跨模块 M3 表面、排版、控件样式常量统一由此文件导出，
 * 各页面/组件按需解构，避免重复定义。
 */
import { cn } from "@/lib/utils";

// ──────────────────────────────────────────────
//  § Surface & Typography（原 m3SurfaceClasses）
// ──────────────────────────────────────────────

/** 跨模块 M3 表面与排版（对齐 tokens.css / docs/ui.md） */
export const m3 = {
  outline: "border-[var(--outline-variant)]",
  card: "overflow-hidden rounded-[var(--radius-lg)] border border-[var(--outline-variant)] bg-card shadow-none",
  panel:
    "rounded-[var(--radius-lg)] border border-[var(--outline-variant)] bg-[var(--surface-container-high)] shadow-none",
  surfaceHigh: "bg-[var(--surface-container-high)]",
  surfaceHighest: "bg-[var(--surface-container-highest)]",
  titleLg: "text-2xl font-normal tracking-tight text-foreground",
  titleMd: "text-xl font-medium text-foreground",
  titleSm: "text-lg font-medium text-foreground",
  /** 表单字段标签（M3 Title Small） */
  fieldLabel: "text-sm font-medium text-foreground",
  label: "text-xs font-medium uppercase tracking-wide text-muted-foreground",
  body: "text-sm text-muted-foreground leading-relaxed",
  bodyEmphasis: "text-sm text-foreground leading-relaxed",
  link: "font-medium text-primary underline-offset-4 transition-colors hover:text-primary/90 hover:underline",
} as const;

// ──────────────────────────────────────────────
//  § DataGrid（原 m3DataGridClasses）
// ──────────────────────────────────────────────

/** M3 表面上的 DataGrid 样式（对齐 docs/ui.md，无 elevation） */
export const m3Grid = {
  root: "flex w-full flex-col overflow-hidden rounded-[var(--radius-lg)] border border-[var(--outline-variant)] bg-card shadow-none",
  main: "relative w-full min-h-0 flex-1 overflow-auto",
  columnHeaders:
    "sticky top-0 z-10 border-b border-[var(--outline-variant)] bg-[var(--surface-container-high)]",
  columnHeader:
    "px-3 py-2.5 text-left text-[11px] font-medium tracking-wide text-foreground",
  columnHeaderAlignCenter: "text-center",
  columnHeaderAlignRight: "text-right",
  row: "border-b border-[var(--outline-variant)] transition-colors last:border-b-0",
  rowInteractive: "cursor-pointer hover:bg-[var(--state-hover)]",
  rowSelected: "bg-[var(--menu-list-item-active-bg)]",
  cell: "px-3 py-2.5 align-middle text-sm text-foreground",
  cellAlignCenter: "text-center",
  cellAlignRight: "text-right",
  footer:
    "flex flex-wrap items-center justify-between gap-3 border-t border-[var(--outline-variant)] bg-card px-3 py-2 text-sm text-muted-foreground",
  overlay: "absolute inset-0 z-20 flex items-center justify-center bg-card/80",
  empty: "px-4 py-12 text-center text-sm text-muted-foreground",
} as const;

// ──────────────────────────────────────────────
//  § Button（原 m3ButtonClasses，re-export 自 m3-button-variants）
// ──────────────────────────────────────────────

/** M3 按钮样式入口（对齐 docs/ui.md § M3 Button） */
export {
  m3ButtonControlShellClassName,
  m3ButtonInteractiveClassName,
  m3ButtonOutlinedClassName,
  m3ButtonVariants,
  m3OutlinedButtonClassName,
  m3ToolbarControlClassName,
  type M3ButtonVariantProps,
} from "@/components/ui/m3-button/m3ButtonVariants";

// ──────────────────────────────────────────────
//  § Input（原 m3InputClasses）
// ──────────────────────────────────────────────

export {
  inputClassName as m3InputClassName,
  inputClassName as m3OutlinedInputClassName,
} from "@/components/ui/input/input-variants";

// ──────────────────────────────────────────────
//  § Toolbar Input（原 m3ToolbarClasses）
// ──────────────────────────────────────────────

/** 工具栏控件壳层样式（输入框等；按钮见 Button 部分） */
export const m3ToolbarInputClassName = [
  "h-9 min-w-0 rounded-[var(--radius-sm)] border border-[var(--outline-variant)] bg-background px-3 text-sm shadow-none transition-colors outline-none",
  "placeholder:text-muted-foreground",
  "focus-visible:border-2 focus-visible:border-primary",
  "disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-38",
].join(" ");

// ──────────────────────────────────────────────
//  § Select（原 m3SelectClasses）
// ──────────────────────────────────────────────

/** M3 outlined select trigger (Font Awesome chevron; hide default Lucide icon). */
export const m3SelectTriggerClassName = cn(
  // 使用 m3ButtonControlShellClassName 等价内联值，避免循环依赖
  "inline-flex shrink-0 items-center justify-center gap-2 font-medium shadow-none",
  "cursor-pointer transition-colors outline-none select-none",
  "focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20",
  "disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50",
  "[&_svg]:pointer-events-none [&_svg]:shrink-0",
  "border bg-background border-[var(--outline-variant)] text-foreground",
  "hover:bg-[var(--state-hover)]",
  "h-9 px-3 text-sm",
  "rounded-[var(--radius-sm)]",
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

// ──────────────────────────────────────────────
//  § Segmented Control（原 m3SegmentedClasses）
// ──────────────────────────────────────────────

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
