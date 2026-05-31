import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

/** M3 按钮交互态（悬停 / 聚焦 / 禁用），各 variant 共用。 */
export const m3ButtonInteractiveClassName = cn(
  "cursor-pointer transition-colors outline-none select-none",
  "focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20",
  "disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50",
  "[&_svg]:pointer-events-none [&_svg]:shrink-0",
);

/**
 * Material Design 3 按钮变体。
 * - `outlined` + `rounded`：工具栏筛选 / 次要操作（与 M3Select 触发器同壳层）
 * - `filled` / `tonal` + `pill`：主操作 /  tonal 容器按钮
 * - `text`：低强调文字按钮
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
        /** 工具栏 / 筛选行（与 Select、Input 对齐） */
        rounded: "rounded-[var(--radius-sm)]",
        /** 标准 M3 药丸按钮 */
        pill: "rounded-full",
      },
    },
    defaultVariants: {
      variant: "outlined",
      size: "default",
      shape: "rounded",
    },
  },
);

export type M3ButtonVariantProps = VariantProps<typeof m3ButtonVariants>;

/** Outlined 工具栏按钮（如「以图搜图」）— 纯 className 复用 */
export const m3ButtonOutlinedClassName = m3ButtonVariants({
  variant: "outlined",
  size: "default",
  shape: "rounded",
});

/**
 * Outlined 控件壳层（Select 触发器、Outlined 按钮共用）。
 * Select 在此基础上追加 `justify-between`、`min-w-*` 等。
 */
export const m3ButtonControlShellClassName = m3ButtonOutlinedClassName;

/** @deprecated 使用 `m3ButtonOutlinedClassName` */
export const m3OutlinedButtonClassName = m3ButtonOutlinedClassName;

/** @deprecated 使用 `m3ButtonControlShellClassName` */
export const m3ToolbarControlClassName = m3ButtonControlShellClassName;
