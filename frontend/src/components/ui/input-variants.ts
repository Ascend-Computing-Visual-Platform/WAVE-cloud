import { cva } from "class-variance-authority";

import { m3OutlinedInputClassName } from "@/lib/m3InputClasses";
import { cn } from "@/lib/utils";

export const inputVariants = cva(
  "h-10 w-full min-w-0 py-2 text-base transition-colors outline-none file:inline-flex file:h-8 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:border-2 focus-visible:border-primary disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-38 aria-invalid:border-destructive aria-invalid:focus-visible:border-destructive md:text-sm",
  {
    variants: {
      variant: {
        default:
          "rounded-sm border border-input bg-background px-4",
        outlined: cn(m3OutlinedInputClassName, "border px-4"),
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);
