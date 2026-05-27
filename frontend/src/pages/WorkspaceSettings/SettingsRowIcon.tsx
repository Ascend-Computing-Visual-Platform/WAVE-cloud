import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function SettingsRowIcon({
  children,
  variant = "muted",
  size = "md",
  "aria-label": ariaLabel,
}: {
  children: ReactNode;
  variant?: "primary" | "muted";
  size?: "md" | "lg";
  "aria-label"?: string;
}) {
  return (
    <div
      className={cn(
        "flex size-10 shrink-0 items-center justify-center rounded-md bg-muted text-base text-muted-foreground",
        size === "lg" && "size-12 text-xl",
        variant === "primary" && "bg-primary/10 text-primary",
      )}
      aria-hidden={ariaLabel ? undefined : true}
      aria-label={ariaLabel}
    >
      {children}
    </div>
  );
}
