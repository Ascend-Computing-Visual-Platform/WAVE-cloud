import { NavLink, useLocation } from "react-router-dom";
import { useShellNavStore } from "@/stores/shellNavStore";
import { ShellNavTooltip } from "./ShellNavRailUi";
import {
  shellNavItemIconClass,
  shellNavItemLabelClass,
  shellNavLinkClass,
} from "./shellNavLinkClass";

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
  const collapsed = useShellNavStore((s) => s.collapsed);
  const prefixActive =
    matchPaths?.some(
      (p) => location.pathname === p || location.pathname.startsWith(`${p}/`),
    ) ?? false;

  const linkClass = (active: boolean) =>
    shellNavLinkClass(active || prefixActive, undefined, collapsed);

  const inner = () => (
    <>
      <i className={shellNavItemIconClass(icon)} aria-hidden />
      <span className={shellNavItemLabelClass}>{label}</span>
    </>
  );

  if (external) {
    return (
      <ShellNavTooltip label={label}>
        <a
          href={to}
          target="_blank"
          rel="noopener noreferrer"
          className={linkClass(false)}
          aria-label={label}
        >
          {inner()}
        </a>
      </ShellNavTooltip>
    );
  }

  return (
    <ShellNavTooltip label={label}>
      <NavLink to={to} end={end} className={({ isActive }) => linkClass(isActive || prefixActive)}>
        {inner()}
      </NavLink>
    </ShellNavTooltip>
  );
}
