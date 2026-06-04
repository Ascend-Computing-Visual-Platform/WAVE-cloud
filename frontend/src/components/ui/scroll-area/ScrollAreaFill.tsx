import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { ScrollArea, ScrollBar } from "./ScrollArea";

/** 纵向可滚动区域（flex 子项占满剩余高度） */
export function ScrollAreaFill({
  className,
  children,
  ...props
}: ComponentProps<typeof ScrollArea>) {
  return (
    <ScrollArea className={cn("min-h-0 flex-1", className)} {...props}>
      {children}
    </ScrollArea>
  );
}

/** 横向可滚动区域（标签栏、产物条等） */
export function ScrollAreaX({
  className,
  children,
  ...props
}: ComponentProps<typeof ScrollArea>) {
  return (
    <ScrollArea className={cn("w-full min-w-0", className)} {...props}>
      <ScrollBar orientation="horizontal" />
      {children}
    </ScrollArea>
  );
}
