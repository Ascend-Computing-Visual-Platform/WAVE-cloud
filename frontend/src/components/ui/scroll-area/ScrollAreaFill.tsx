import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import {
  ScrollArea,
  ScrollBar,
  scrollAreaViewportHorizontalContentClassName,
} from "./ScrollArea";

/** flex 列布局中占满剩余高度并纵向滚动（父级需 min-h-0 + overflow-hidden） */
export function ScrollAreaFill({
  className,
  viewportClassName,
  children,
  ...props
}: ComponentProps<typeof ScrollArea>) {
  return (
    <ScrollArea
      className={cn("min-h-0 flex-1 basis-0 self-stretch", className)}
      viewportClassName={cn("overscroll-contain", viewportClassName)}
      {...props}
    >
      {children}
    </ScrollArea>
  );
}

/** 固定高度 flex 对话框的中间可滚动区域 */
export function ScrollAreaDialogBody({
  className,
  children,
  ...props
}: ComponentProps<typeof ScrollAreaFill>) {
  return (
    <ScrollAreaFill className={cn("px-6 pr-3 pb-2", className)} {...props}>
      {children}
    </ScrollAreaFill>
  );
}

/** 横向可滚动区域（标签栏、产物条等） */
export function ScrollAreaX({
  className,
  viewportClassName,
  children,
  ...props
}: ComponentProps<typeof ScrollArea>) {
  return (
    <ScrollArea
      className={cn("w-full min-w-0", className)}
      viewportClassName={cn(
        scrollAreaViewportHorizontalContentClassName,
        viewportClassName,
      )}
      {...props}
    >
      <ScrollBar orientation="horizontal" />
      {children}
    </ScrollArea>
  );
}
