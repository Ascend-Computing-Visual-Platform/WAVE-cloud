import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function ToolbarIconButton({
  icon,
  label,
  onClick,
  className,
  variant = "default",
}: {
  icon: string;
  label: string;
  onClick?: () => void;
  className?: string;
  variant?: "default" | "danger";
}) {
  return (
    <button
      type="button"
      className={cn(
        "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground",
        variant === "danger" &&
          "text-pink-600 hover:bg-pink-50 hover:text-pink-700 dark:hover:bg-pink-950/30",
        className,
      )}
      aria-label={label}
      onClick={onClick}
    >
      <i className={cn("far text-xs", icon)} aria-hidden />
    </button>
  );
}

export function ToolbarTextButton({
  icon,
  label,
  onClick,
  className,
  variant = "default",
  children,
}: {
  icon: string;
  label: string;
  onClick?: () => void;
  className?: string;
  variant?: "default" | "danger";
  children?: ReactNode;
}) {
  return (
    <button
      type="button"
      className={cn(
        "flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground",
        variant === "danger" &&
          "text-pink-600 hover:bg-pink-50 hover:text-pink-700 dark:hover:bg-pink-950/30",
        className,
      )}
      onClick={onClick}
    >
      <i className={cn("far text-xs", icon)} aria-hidden />
      {children ?? label}
    </button>
  );
}
