import { cva } from "class-variance-authority";

/** M3 药丸形 outlined 文本输入基础样式 */
export const inputClassName = [
  "w-full min-w-0 rounded-[var(--radius-full)] border border-[var(--outline-variant)] bg-background px-4 py-2 shadow-none transition-colors outline-none",
  "file:inline-flex file:h-8 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground",
  "placeholder:text-muted-foreground focus-visible:border-2 focus-visible:border-primary",
  "disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-38",
  "aria-invalid:border-destructive aria-invalid:focus-visible:border-destructive",
].join(" ");

/** 隐藏 number 输入框右侧原生步进箭头 */
export const inputNumberSpinnerHiddenClassName =
  "[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-inner-spin-button]:m-0 [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-outer-spin-button]:m-0";

export const inputVariants = cva(inputClassName, {
  variants: {
    size: {
      default: "h-10 text-base md:text-sm",
      sm: "h-9 text-sm",
    },
    variant: {
      default: "",
      /** @deprecated 与 default 相同，保留以兼容旧用法 */
      outlined: "",
    },
  },
  defaultVariants: {
    size: "default",
    variant: "default",
  },
});
