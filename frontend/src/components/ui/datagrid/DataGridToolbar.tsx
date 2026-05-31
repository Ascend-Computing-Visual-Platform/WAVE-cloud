import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type DataGridToolbarProps = {
  children?: ReactNode;
  className?: string;
};

/** 对齐 MUI X `GridToolbar` 插槽：工具栏区域 */
export function DataGridToolbar({ children, className }: DataGridToolbarProps) {
  if (!children) return null;
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-2 border-b border-[var(--outline-variant)] px-3 py-2",
        className,
      )}
    >
      {children}
    </div>
  );
}
