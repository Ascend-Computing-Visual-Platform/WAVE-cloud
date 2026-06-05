import { motion } from "framer-motion";
import type { ReactNode } from "react";
import { motionDuration, motionEase, pageVariants, useMotionEnabled } from "@/lib/motion";

export function PageTransition({
  children,
  routeKey,
  enabled = true,
}: {
  children: ReactNode;
  routeKey: string;
  enabled?: boolean;
}) {
  const motionEnabled = useMotionEnabled();

  if (!enabled || !motionEnabled) {
    return (
      <div key={routeKey} className="flex min-h-0 min-w-0 flex-1 flex-col">
        {children}
      </div>
    );
  }

  return (
    <motion.div
      key={routeKey}
      initial="initial"
      animate="animate"
      exit="exit"
      variants={pageVariants}
      transition={{ duration: motionDuration.fast, ease: motionEase.m3 }}
      className="flex min-h-0 min-w-0 flex-1 flex-col"
    >
      {children}
    </motion.div>
  );
}
