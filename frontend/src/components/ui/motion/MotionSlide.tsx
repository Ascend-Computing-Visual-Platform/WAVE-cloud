import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { motionSlideClass } from "./motion-presets";
import type { MotionDirection, MotionDuration } from "./types";

export function MotionSlide({
  children,
  className,
  direction = "bottom",
  duration = "medium",
  delay,
}: {
  children: ReactNode;
  className?: string;
  direction?: MotionDirection;
  duration?: MotionDuration;
  delay?: number;
}) {
  return (
    <div
      data-slot="motion-slide"
      className={cn(motionSlideClass(direction, duration), className)}
      style={delay != null ? { animationDelay: `${delay}ms` } : undefined}
    >
      {children}
    </div>
  );
}
