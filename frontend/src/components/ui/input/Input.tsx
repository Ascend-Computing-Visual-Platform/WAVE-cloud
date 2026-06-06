import * as React from "react";
import { type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";
import { inputNumberSpinnerHiddenClassName, inputVariants } from "./inputVariants";

export type InputProps = Omit<React.ComponentProps<"input">, "size"> &
  VariantProps<typeof inputVariants>;

export function Input({ className, type, variant, size, ...props }: InputProps) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        inputVariants({ variant, size, className }),
        type === "number" && inputNumberSpinnerHiddenClassName,
      )}
      {...props}
    />
  );
}
