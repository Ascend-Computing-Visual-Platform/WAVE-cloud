import type { PointerEventHandler } from "react";
import { useMotionPress } from "./useMotionPress";
import { useMotionRipple } from "./useMotionRipple";

type MotionPressableOptions = {
  color?: string;
  centered?: boolean;
  disabled?: boolean;
  releaseFocusOnPointerUp?: boolean;
};

export function useMotionPressable({
  color,
  centered,
  disabled = false,
  releaseFocusOnPointerUp = false,
}: MotionPressableOptions = {}) {
  const ripple = useMotionRipple({ color, centered: centered ?? true, disabled });
  const press = useMotionPress({ disabled, releaseFocusOnPointerUp });

  const onPointerDown: PointerEventHandler<Element> = (event) => {
    press.onPointerDown(event);
    ripple.onPointerDown(event);
  };

  const onPointerUp: PointerEventHandler<Element> = (event) => {
    press.onPointerUp(event);
    ripple.clearRipples();
  };

  const onPointerLeave: PointerEventHandler<Element> = () => {
    press.onPointerLeave();
  };

  const onPointerCancel: PointerEventHandler<Element> = () => {
    press.onPointerCancel();
  };

  return {
    enabled: ripple.enabled,
    color: ripple.color,
    ripples: ripple.ripples,
    pressed: press.pressed,
    pressProps: press.pressProps,
    onPointerDown,
    onPointerUp,
    onPointerLeave,
    onPointerCancel,
  };
}
