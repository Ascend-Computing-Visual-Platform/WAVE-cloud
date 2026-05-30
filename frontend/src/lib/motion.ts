import { useReducedMotion } from "framer-motion";

export const motionDuration = {
  fast: 0.2,
  overlay: 0.3,
} as const;

export {
  motionDialogContent,
  motionDuration as motionDurationClass,
  motionEnterFromBottom,
  motionEnterFromLeft,
  motionOverlayBackdrop,
  motionOverlayContent,
  motionSheetContent,
} from "./motionClasses";

export const motionEase = {
  m3: [0.2, 0, 0, 1] as const,
};

export const pageVariants = {
  initial: { opacity: 0, y: 4 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -4 },
};

export const staggerContainerVariants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.04, delayChildren: 0.02 },
  },
};

export const staggerItemVariants = {
  hidden: { opacity: 0, y: 6 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: motionDuration.fast, ease: motionEase.m3 },
  },
};

export function useMotionEnabled(): boolean {
  return !useReducedMotion();
}
