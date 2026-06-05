import { Slot } from "radix-ui";
import type { ComponentProps, PointerEventHandler, ReactElement } from "react";
import { cn } from "@/lib/utils";
import { MotionRippleLayer } from "./MotionRippleLayer";
import { motionPressScaleClass, motionRippleContainerClass } from "./motion-presets";
import { useMotionPressable } from "./useMotionPressable";

type MotionPressableProps = Omit<
  ComponentProps<"div">,
  "onPointerDown" | "onPointerUp" | "onPointerLeave" | "onPointerCancel"
> & {
  asChild?: boolean;
  ripple?: boolean;
  rippleColor?: string;
  rippleCentered?: boolean;
  disabled?: boolean;
  releaseFocusOnPointerUp?: boolean;
  onPointerDown?: PointerEventHandler<Element>;
  onPointerUp?: PointerEventHandler<Element>;
  onPointerLeave?: PointerEventHandler<Element>;
  onPointerCancel?: PointerEventHandler<Element>;
};

export function MotionPressable({
  asChild = false,
  ripple = true,
  rippleColor,
  rippleCentered = false,
  disabled = false,
  releaseFocusOnPointerUp = false,
  className,
  children,
  onPointerDown,
  onPointerUp,
  onPointerLeave,
  onPointerCancel,
  ...props
}: MotionPressableProps) {
  const {
    enabled: rippleEnabled,
    ripples,
    onPointerDown: pressableOnPointerDown,
    onPointerUp: pressableOnPointerUp,
    onPointerLeave: pressableOnPointerLeave,
    onPointerCancel: pressableOnPointerCancel,
    pressProps,
    color,
  } = useMotionPressable({
    color: rippleColor,
    centered: rippleCentered,
    disabled: disabled || !ripple,
    releaseFocusOnPointerUp,
  });

  const sharedClassName = cn(
    ripple && "group/motion isolate",
    ripple && motionRippleContainerClass,
    !disabled && motionPressScaleClass,
    className,
  );

  const handlePointerDown: PointerEventHandler<Element> = (event) => {
    if (ripple) {
      pressableOnPointerDown(event);
    }
    onPointerDown?.(event);
  };

  const handlePointerUp: PointerEventHandler<Element> = (event) => {
    if (ripple) {
      pressableOnPointerUp(event);
    }
    onPointerUp?.(event);
  };

  const handlePointerLeave: PointerEventHandler<Element> = (event) => {
    if (ripple) {
      pressableOnPointerLeave(event);
    }
    onPointerLeave?.(event);
  };

  const handlePointerCancel: PointerEventHandler<Element> = (event) => {
    if (ripple) {
      pressableOnPointerCancel(event);
    }
    onPointerCancel?.(event);
  };

  const interactionProps = ripple
    ? {
        ...pressProps,
        onPointerDown: handlePointerDown,
        onPointerUp: handlePointerUp,
        onPointerLeave: handlePointerLeave,
        onPointerCancel: handlePointerCancel,
      }
    : {
        onPointerDown,
        onPointerUp,
        onPointerLeave,
        onPointerCancel,
      };

  if (asChild) {
    return (
      <Slot.Root
        data-slot="motion-pressable"
        className={sharedClassName}
        {...interactionProps}
        {...(disabled ? { "aria-disabled": true } : {})}
        {...props}
      >
        {children}
      </Slot.Root>
    );
  }

  return (
    <div
      data-slot="motion-pressable"
      className={sharedClassName}
      {...interactionProps}
      {...(disabled ? { "aria-disabled": true } : {})}
      {...props}
    >
      {children}
      {ripple && rippleEnabled ? (
        <MotionRippleLayer ripples={ripples} color={color} />
      ) : null}
    </div>
  );
}

export function MotionPressableAsChild({
  children,
  ripple = true,
  rippleColor,
  rippleCentered = false,
  disabled = false,
  className,
}: {
  children: ReactElement;
  ripple?: boolean;
  rippleColor?: string;
  rippleCentered?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <MotionPressable
      asChild
      ripple={ripple}
      rippleColor={rippleColor}
      rippleCentered={rippleCentered}
      disabled={disabled}
      className={className}
    >
      {children}
    </MotionPressable>
  );
}
