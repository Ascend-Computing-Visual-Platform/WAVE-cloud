import { motion } from "framer-motion";
import { NavLink, useLocation } from "react-router-dom";
import { cn } from "@/lib/utils";
import { motionDuration, motionEase, useMotionEnabled } from "@/lib/motion";
import { shellNavLinkClass, shellPillRadiusClass } from "./shellNavLinkClass";

function NavLinkInner({ label, icon }: { label: string; icon: string }) {
  return (
    <>
      <i
        className={cn("far fa-fw w-5 text-center text-base", icon)}
        aria-hidden
      />
      <span className="min-w-0 flex-1 truncate">{label}</span>
    </>
  );
}

export function NavLinkItem({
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
  bottom?: boolean;
  matchPaths?: string[];
}) {
  const location = useLocation();
  const motionEnabled = useMotionEnabled();
  const prefixActive =
    matchPaths?.some(
      (p) => location.pathname === p || location.pathname.startsWith(`${p}/`),
    ) ?? false;

  if (external) {
    return (
      <a
        href={to}
        target="_blank"
        rel="noopener noreferrer"
        className={shellNavLinkClass(false)}
        aria-label={label}
      >
        <NavLinkInner label={label} icon={icon} />
      </a>
    );
  }

  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        cn(
          shellNavLinkClass(isActive || prefixActive, "relative"),
          (isActive || prefixActive) && motionEnabled && "bg-transparent text-sidebar-accent-foreground",
        )
      }
    >
      {({ isActive }) => {
        const active = isActive || prefixActive;
        return (
          <>
            {active && motionEnabled ? (
              <motion.span
                layoutId="shell-nav-active"
                className={cn(
                  "pointer-events-none absolute inset-0 bg-sidebar-accent",
                  shellPillRadiusClass,
                )}
                transition={{ duration: motionDuration.fast, ease: motionEase.m3 }}
                aria-hidden
              />
            ) : null}
            <span className="relative z-10 flex w-full items-center gap-3">
              <NavLinkInner label={label} icon={icon} />
            </span>
          </>
        );
      }}
    </NavLink>
  );
}
