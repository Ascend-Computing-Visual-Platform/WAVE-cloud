import { useCallback, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { useMotionRippleEnabled } from "./MotionProvider";
import { useMotionEnabled } from "./useMotionEnabled";

type RippleItem = {
  id: number;
  x: number;
  y: number;
  size: number;
};

export function useMotionRipple({
  color = "var(--primary)",
  centered = false,
  disabled = false,
}: {
  color?: string;
  centered?: boolean;
  disabled?: boolean;
} = {}) {
  const motionEnabled = useMotionEnabled();
  const rippleGloballyEnabled = useMotionRippleEnabled();
  const [ripples, setRipples] = useState<RippleItem[]>([]);
  const idRef = useRef(0);

  const enabled = motionEnabled && rippleGloballyEnabled && !disabled;

  const clearRipples = useCallback(() => {
    setRipples([]);
  }, []);

  const onPointerDown = useCallback(
    (event: ReactPointerEvent<Element>) => {
      if (!enabled || (event.button != null && event.button !== 0)) {
        return;
      }

      const target = event.currentTarget as HTMLElement;
      if (target.hasAttribute("disabled") || target.getAttribute("aria-disabled") === "true") {
        return;
      }

      const rect = target.getBoundingClientRect();
      const width = rect.width || target.offsetWidth || 48;
      const height = rect.height || target.offsetHeight || 48;
      const left = Number.isFinite(rect.left) ? rect.left : 0;
      const top = Number.isFinite(rect.top) ? rect.top : 0;
      const clientX = Number.isFinite(event.clientX) ? event.clientX : left + width / 2;
      const clientY = Number.isFinite(event.clientY) ? event.clientY : top + height / 2;
      const size = Math.max(width, height) * 2.5;
      const x = centered ? width / 2 - size / 2 : clientX - left - size / 2;
      const y = centered ? height / 2 - size / 2 : clientY - top - size / 2;
      const id = ++idRef.current;

      setRipples((current) => [...current, { id, x, y, size }]);
      window.setTimeout(() => {
        setRipples((current) => current.filter((item) => item.id !== id));
      }, 450);
    },
    [centered, enabled],
  );

  return {
    enabled,
    color,
    ripples,
    onPointerDown,
    clearRipples,
  };
}
