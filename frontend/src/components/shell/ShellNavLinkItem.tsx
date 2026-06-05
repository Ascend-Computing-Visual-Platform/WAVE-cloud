import { NavLink, useLocation } from "react-router-dom";
import { MotionRippleLayer } from "@/components/ui/motion/MotionRippleLayer";
import { MotionStateLayer } from "@/components/ui/motion/MotionStateLayer";
import { useMotionPressable } from "@/components/ui/motion/useMotionPressable";
import {
  motionPressScaleClass,
  motionRippleContainerClass,
  motionSurfaceStateLayerClass,
} from "@/components/ui/motion/motion-presets";
import { isPathPrefixActive } from "./isPathPrefixActive";
import { ShellNavTooltip } from "./ShellNavRailUi";
import { cn } from "@/lib/utils";
import {
  shellNavItemIconClass,
  shellNavItemLabelClass,
  shellNavLinkClass,
} from "./shellNavLinkClass";

export function ShellNavLinkItem({
  to,
  label,
  icon,
  end,
  external,
  matchPaths,
}: {
  to: string;
  label: string;
  icon: string;
  end?: boolean;
  external?: boolean;
  matchPaths?: string[];
}) {
  const location = useLocation();
  const prefixActive = matchPaths
    ? isPathPrefixActive(location.pathname, matchPaths)
    : false;
  const {
    enabled: rippleEnabled,
    ripples,
    onPointerDown,
    onPointerUp,
    onPointerLeave,
    onPointerCancel,
    pressProps,
    color: rippleColor,
  } = useMotionPressable({
    color: "var(--foreground)",
    releaseFocusOnPointerUp: true,
  });

  const linkClass = (active: boolean) =>
    cn(
      shellNavLinkClass(active),
      motionRippleContainerClass,
      motionPressScaleClass,
    );

  const inner = () => (
    <>
      <i className={shellNavItemIconClass(icon)} aria-hidden />
      <span className={shellNavItemLabelClass}>{label}</span>
    </>
  );

  const interactionProps = {
    ...pressProps,
    onPointerDown,
    onPointerUp,
    onPointerLeave,
    onPointerCancel,
  };

  if (external) {
    return (
      <ShellNavTooltip label={label}>
        <a
          href={to}
          target="_blank"
          rel="noopener noreferrer"
          className={linkClass(false)}
          aria-label={label}
          {...interactionProps}
        >
          <MotionStateLayer className={motionSurfaceStateLayerClass} />
          {inner()}
          {rippleEnabled ? (
            <MotionRippleLayer ripples={ripples} color={rippleColor} />
          ) : null}
        </a>
      </ShellNavTooltip>
    );
  }

  return (
    <ShellNavTooltip label={label}>
      <NavLink
        to={to}
        end={end}
        className={({ isActive }) => linkClass(isActive || prefixActive)}
        {...interactionProps}
      >
        <MotionStateLayer className={motionSurfaceStateLayerClass} />
        {inner()}
        {rippleEnabled ? (
          <MotionRippleLayer ripples={ripples} color={rippleColor} />
        ) : null}
      </NavLink>
    </ShellNavTooltip>
  );
}
