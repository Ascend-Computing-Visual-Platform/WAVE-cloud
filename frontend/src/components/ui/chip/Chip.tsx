import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Chip({
  children,
  color = "accent",
  className = "",
}: {
  children: ReactNode;
  /** @deprecated Use `accent` (default) or `muted`. */
  color?: "accent" | "muted" | "purple";
  className?: string;
}) {
  const resolved = color === "purple" ? "accent" : color;
  const colors =
    resolved === "accent"
      ? "bg-secondary text-secondary-foreground ring-1 ring-border"
      : "bg-muted text-muted-foreground";
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium",
        colors,
        className,
      )}
    >
      {children}
    </span>
  );
}
