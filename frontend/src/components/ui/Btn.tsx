import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type BtnVariant = "primary" | "secondary" | "ghost";
type BtnSize = "default" | "small" | "xsmall";

const variantMap = {
  primary: "default",
  secondary: "outline",
  ghost: "ghost",
} as const;

const sizeMap = {
  default: "default",
  small: "sm",
  xsmall: "xs",
} as const;

/** @deprecated Prefer `Button` from `@/components/ui/button`. Thin M3-compatible wrapper. */
export function Btn({
  variant = "primary",
  size = "default",
  circle,
  square,
  className = "",
  children,
  ...props
}: Omit<ComponentProps<typeof Button>, "variant" | "size"> & {
  variant?: BtnVariant;
  size?: BtnSize;
  circle?: boolean;
  square?: boolean;
}) {
  const iconSize = size === "xsmall" ? "icon-xs" : "icon-sm";
  const buttonSize = circle || square ? iconSize : sizeMap[size];

  return (
    <Button
      variant={variantMap[variant]}
      size={buttonSize}
      className={cn(square && "!rounded-[var(--radius-sm)]", className)}
      {...props}
    >
      {children}
    </Button>
  );
}
