import * as React from "react"
import { type VariantProps } from "class-variance-authority"
import { Slot } from "radix-ui"

import { MotionRippleLayer } from "@/components/ui/motion/MotionRippleLayer"
import { MotionStateLayer } from "@/components/ui/motion/MotionStateLayer"
import { useMotionPressable } from "@/components/ui/motion/useMotionPressable"
import {
  motionPressScaleClass,
  motionRippleContainerClass,
} from "@/components/ui/motion/motionPresets"
import { cn } from "@/lib/utils"
import {
  buttonPressLayerClass,
  buttonRippleColorClass,
  buttonStateLayerClass,
  buttonVariants,
} from "./buttonVariants"

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ripple = true,
  children,
  onPointerDown,
  onPointerUp,
  onPointerLeave,
  onPointerCancel,
  disabled,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
    ripple?: boolean
  }) {
  const resolvedVariant = variant ?? "default"
  const showRipple = ripple && resolvedVariant !== "link" && !asChild
  const {
    enabled: rippleEnabled,
    ripples,
    onPointerDown: pressableOnPointerDown,
    onPointerUp: pressableOnPointerUp,
    onPointerLeave: pressableOnPointerLeave,
    onPointerCancel: pressableOnPointerCancel,
    pressProps,
    pressed,
    color: rippleColor,
  } = useMotionPressable({
    color: buttonRippleColorClass[resolvedVariant],
    disabled: disabled || !showRipple,
    releaseFocusOnPointerUp: true,
  })

  const sharedClassName = cn(
    buttonVariants({ variant: resolvedVariant, size, className }),
    showRipple && motionRippleContainerClass,
    showRipple && motionPressScaleClass,
  )

  const interactionHandlers = showRipple
    ? {
        ...pressProps,
        onPointerDown: (event: React.PointerEvent<HTMLButtonElement>) => {
          pressableOnPointerDown(event)
          onPointerDown?.(event)
        },
        onPointerUp: (event: React.PointerEvent<HTMLButtonElement>) => {
          pressableOnPointerUp(event)
          onPointerUp?.(event)
        },
        onPointerLeave: (event: React.PointerEvent<HTMLButtonElement>) => {
          pressableOnPointerLeave(event)
          onPointerLeave?.(event)
        },
        onPointerCancel: (event: React.PointerEvent<HTMLButtonElement>) => {
          pressableOnPointerCancel(event)
          onPointerCancel?.(event)
        },
      }
    : {
        onPointerDown,
        onPointerUp,
        onPointerLeave,
        onPointerCancel,
      }

  if (asChild) {
    return (
      <Slot.Root
        data-slot="button"
        data-variant={resolvedVariant}
        data-size={size}
        className={sharedClassName}
        {...props}
      >
        {children}
      </Slot.Root>
    )
  }

  return (
    <button
      type="button"
      data-slot="button"
      data-variant={resolvedVariant}
      data-size={size}
      disabled={disabled}
      className={sharedClassName}
      {...props}
      {...interactionHandlers}
    >
      {showRipple && rippleEnabled ? (
        <MotionStateLayer
          className={cn(
            buttonPressLayerClass[resolvedVariant],
            buttonStateLayerClass[resolvedVariant],
          )}
          pressed={pressed}
        />
      ) : null}
      {children}
      {showRipple && rippleEnabled ? (
        <MotionRippleLayer ripples={ripples} color={rippleColor} />
      ) : null}
    </button>
  )
}

export { Button }
