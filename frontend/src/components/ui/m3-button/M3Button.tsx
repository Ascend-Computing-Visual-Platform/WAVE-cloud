import type { ComponentProps } from "react";
import type { VariantProps } from "class-variance-authority";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { m3ButtonVariants } from "@/lib/m3Classes";

type M3Variant = NonNullable<VariantProps<typeof m3ButtonVariants>["variant"]>;
type M3Size = NonNullable<VariantProps<typeof m3ButtonVariants>["size"]>;

const VARIANT_MAP = {
  outlined: "outline",
  filled: "default",
  tonal: "tonal",
  text: "ghost",
} as const satisfies Record<M3Variant, "outline" | "default" | "tonal" | "ghost">;

const SIZE_MAP = {
  default: "toolbar",
  compact: "xs",
  sm: "sm",
  lg: "lg",
  icon: "icon-sm",
  "icon-sm": "icon-xs",
} as const satisfies Record<M3Size, "toolbar" | "xs" | "sm" | "lg" | "icon-sm" | "icon-xs">;

export type M3ButtonProps = ComponentProps<"button"> &
  VariantProps<typeof m3ButtonVariants>;

/** 兼容 API：内部委托 `@/components/ui/button`（MD3 药丸样式）。新代码请直接用 `Button`。 */
export function M3Button({
  className,
  variant = "outlined",
  size = "default",
  shape = "pill",
  type = "button",
  ...props
}: M3ButtonProps) {
  const m3Variant = variant ?? "outlined";
  const m3Size = size ?? "default";

  return (
    <Button
      type={type}
      data-slot="button"
      data-m3-variant={m3Variant}
      variant={VARIANT_MAP[m3Variant]}
      size={SIZE_MAP[m3Size]}
      className={cn(shape === "rounded" && "rounded-full", className)}
      {...props}
    />
  );
}
