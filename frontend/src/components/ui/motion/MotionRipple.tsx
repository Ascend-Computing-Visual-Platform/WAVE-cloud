import { MotionRippleLayer } from "./MotionRippleLayer";
import { useMotionRipple } from "./useMotionRipple";

/**
 * 视觉层组件：须与 `useMotionRipple` 的 `onPointerDown` 挂载在同一可点击父节点上。
 * 推荐在 `Button` / `MotionPressable` 内使用 hook + `MotionRippleLayer`。
 */
export function MotionRipple({
  color = "var(--primary)",
  centered = false,
  disabled = false,
  className,
}: {
  color?: string;
  centered?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  const { enabled, ripples, color: rippleColor } = useMotionRipple({
    color,
    centered,
    disabled,
  });

  if (!enabled) {
    return null;
  }

  return <MotionRippleLayer ripples={ripples} color={rippleColor} className={className} />;
}

export { useMotionRipple } from "./useMotionRipple";
export { MotionRippleLayer } from "./MotionRippleLayer";
