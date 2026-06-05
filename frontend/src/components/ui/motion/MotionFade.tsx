import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { motionFadeClass } from "./motion-presets";
import type { MotionDuration } from "./types";

export function MotionFade({
  children,
  className,
  duration = "short",
  delay,
}: {
  children: ReactNode;
  className?: string;
  duration?: MotionDuration;
  delay?: number;
}) {
  return (
    <div
      data-slot="motion-fade"
      className={cn(motionFadeClass(duration), className)}
      style={delay != null ? { animationDelay: `${delay}ms` } : undefined}
    >
      {children}
    </div>
  );
}
