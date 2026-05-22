import * as React from "react"

import { cn } from "@/lib/utils"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-10 w-full min-w-0 rounded-sm border border-input bg-background px-4 py-2 text-base transition-colors outline-none file:inline-flex file:h-8 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:border-primary focus-visible:border-2 focus-visible:px-[calc(1rem-1px)] disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-38 aria-invalid:border-destructive aria-invalid:focus-visible:border-destructive md:text-sm",
        className
      )}
      {...props}
    />
  )
}

export { Input }
