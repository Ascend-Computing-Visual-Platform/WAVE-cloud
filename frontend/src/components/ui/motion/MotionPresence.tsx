import { AnimatePresence, type AnimatePresenceProps } from "framer-motion";
import type { ReactNode } from "react";
import { useMotionEnabled } from "./useMotionEnabled";

export function MotionPresence({
  children,
  enabled = true,
  ...props
}: AnimatePresenceProps & {
  children: ReactNode;
  enabled?: boolean;
}) {
  const motionEnabled = useMotionEnabled();

  if (!enabled || !motionEnabled) {
    return <>{children}</>;
  }

  return <AnimatePresence {...props}>{children}</AnimatePresence>;
}
