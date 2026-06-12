/**
 * 兼容层：交互按钮请优先 `@/components/ui/button`。
 * `m3Button*` class 供 M3Select 触发器等药丸壳层复用。
 */
export {
  m3ButtonControlShellClassName,
  m3ButtonInteractiveClassName,
  m3ButtonOutlinedClassName,
  m3ButtonVariants,
  type M3ButtonVariantProps,
} from "@/lib/m3Classes";
export { M3Button, type M3ButtonProps } from "./M3Button";
