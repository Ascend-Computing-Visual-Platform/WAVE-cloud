import * as React from "react"
import { Checkbox as CheckboxPrimitive } from "radix-ui"

import { cn } from "@/lib/utils"

function Checkbox({
  className,
  ...props
}: React.ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        "group relative flex size-[18px] shrink-0 items-center justify-center border-2 outline-none",
        "transition-colors duration-150",
        "border-[var(--outline)] data-[state=checked]:border-primary data-[state=checked]:bg-primary",
        "focus-visible:ring-2 focus-visible:ring-primary/30",
        "disabled:cursor-not-allowed disabled:opacity-38",
        "aria-invalid:border-destructive aria-invalid:data-[state=checked]:bg-destructive aria-invalid:data-[state=checked]:border-destructive",
        className,
      )}
      {...props}
    >
      <span
        className={cn(
          "pointer-events-none absolute -inset-[11px] z-0 rounded-full",
          "transition-colors duration-200",
          "group-hover:bg-[var(--state-hover)] group-focus-visible:bg-[var(--state-focus)]",
          "group-active:bg-[var(--state-pressed)]",
        )}
      />
      <CheckboxPrimitive.Indicator className="relative z-10 flex items-center justify-center">
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="text-primary-foreground"
        >
          <path d="M20 6 9 17l-5-5" />
        </svg>
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  )
}

export { Checkbox }
