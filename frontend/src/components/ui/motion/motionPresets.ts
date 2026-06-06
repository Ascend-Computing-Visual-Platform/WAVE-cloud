import type { MotionDirection, MotionDuration } from "./types";

/** M3 动效时长（与 tokens.css --motion-duration-* 对齐） */
export const motionDurationMs = {
  short: 200,
  medium: 300,
} as const;

export const motionDurationClass = {
  short: "duration-200",
  medium: "duration-300",
} as const;

export const motionEasingClass = "ease-[cubic-bezier(0.2,0,0,1)]";

export const motionPressScaleClass =
  "transition-transform data-[pressed=true]:scale-[0.98] motion-pressable-transform";

export const motionRippleContainerClass = "relative overflow-hidden";

/** 表面控件（Card、Shell 导航等）共用的 state layer */
export const motionSurfaceStateLayerClass =
  "group-hover/motion:bg-[var(--state-hover)] group-data-[pressed=true]/motion:bg-[var(--state-pressed)] group-data-[pressed=true]/motion:opacity-100";

const slideEnterClass: Record<MotionDirection, string> = {
  bottom: "motion-enter-from-bottom",
  top: "motion-enter-from-top",
  left: "motion-enter-from-left",
  right: "motion-enter-from-right",
};

export function motionFadeClass(duration: MotionDuration = "short"): string {
  return `animate-in fade-in-0 ${motionDurationClass[duration]}`;
}

export function motionSlideClass(
  direction: MotionDirection = "bottom",
  duration: MotionDuration = "medium",
): string {
  return `${slideEnterClass[direction]} ${motionDurationClass[duration]}`;
}

export function motionFadeSlideClass(
  direction: MotionDirection = "bottom",
  duration: MotionDuration = "medium",
): string {
  return motionSlideClass(direction, duration);
}

/** Re-export low-level overlay class constants for a single import path. */
export {
  motionDialogContent,
  motionDuration as motionOverlayDurationClass,
  motionEnterFromBottom,
  motionEnterFromLeft,
  motionOverlayBackdrop,
  motionOverlayContent,
  motionSheetContent,
} from "@/lib/motionClasses";

export {
  motionDuration,
  motionEase,
  pageVariants,
  staggerContainerVariants,
  staggerItemVariants,
} from "@/lib/motion";
