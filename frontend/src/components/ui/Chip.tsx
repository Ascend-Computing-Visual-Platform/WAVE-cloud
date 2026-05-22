import type { ReactNode } from "react";

export function Chip({
  children,
  color = "purple",
  className = "",
}: {
  children: ReactNode;
  color?: "purple" | "gray";
  className?: string;
}) {
  const colors =
    color === "purple"
      ? "bg-violet-100 text-violet-800 ring-1 ring-violet-200/70"
      : "bg-muted text-muted-foreground";
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${colors} ${className}`}
    >
      {children}
    </span>
  );
}
