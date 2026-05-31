import type { ComponentProps } from "react";
import type { VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";
import { m3ButtonVariants } from "./m3-button-variants";

export type M3ButtonProps = ComponentProps<"button"> &
  VariantProps<typeof m3ButtonVariants>;

export function M3Button({
  className,
  variant,
  size,
  shape,
  type = "button",
  ...props
}: M3ButtonProps) {
  return (
    <button
      type={type}
      data-slot="m3-button"
      data-variant={variant ?? "outlined"}
      data-size={size ?? "default"}
      className={cn(m3ButtonVariants({ variant, size, shape, className }))}
      {...props}
    />
  );
}

/** @deprecated 使用 `<M3Button variant="outlined" />` */
export function M3OutlinedButton(props: Omit<M3ButtonProps, "variant">) {
  return <M3Button variant="outlined" {...props} />;
}
