import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/** 输入框外层槽位：用于放置前缀 / 后缀图标或按钮 */
export function InputSlot({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return <div className={cn("relative min-w-0", className)}>{children}</div>;
}

export function InputAffix({
  side = "start",
  className,
  children,
}: {
  side?: "start" | "end";
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "absolute top-1/2 flex -translate-y-1/2 items-center",
        side === "start"
          ? "pointer-events-none left-3"
          : "right-0 pointer-events-auto",
        className,
      )}
    >
      {children}
    </div>
  );
}
