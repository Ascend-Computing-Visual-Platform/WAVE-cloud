import {
  useCallback,
  useEffect,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";

export function useMotionPress({
  disabled = false,
  releaseFocusOnPointerUp = false,
}: {
  disabled?: boolean;
  releaseFocusOnPointerUp?: boolean;
} = {}) {
  const [pressed, setPressed] = useState(false);

  useEffect(() => {
    if (!pressed) {
      return;
    }
    const release = () => {
      setPressed(false);
    };
    window.addEventListener("pointerup", release, { passive: true });
    window.addEventListener("pointercancel", release, { passive: true });
    return () => {
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", release);
    };
  }, [pressed]);

  const onPointerDown = useCallback(
    (event: ReactPointerEvent<Element>) => {
      if (disabled || (event.button != null && event.button !== 0)) {
        return;
      }
      setPressed(true);
    },
    [disabled],
  );

  const onPointerUp = useCallback(
    (event: ReactPointerEvent<Element>) => {
      setPressed(false);
      if (releaseFocusOnPointerUp && event.pointerType === "mouse") {
        const target = event.currentTarget;
        if (target instanceof HTMLElement) {
          target.blur();
        }
      }
    },
    [releaseFocusOnPointerUp],
  );

  const onPointerLeave = useCallback(() => {
    setPressed(false);
  }, []);

  const onPointerCancel = useCallback(() => {
    setPressed(false);
  }, []);

  return {
    pressed,
    onPointerDown,
    onPointerUp,
    onPointerLeave,
    onPointerCancel,
    pressProps: pressed ? ({ "data-pressed": true } as const) : {},
  };
}
