import { NavLink, useLocation } from "react-router-dom";
import { isPathPrefixActive } from "./isPathPrefixActive";
import { ShellNavTooltip } from "./ShellNavRailUi";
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

  const linkClass = (active: boolean) => shellNavLinkClass(active || prefixActive);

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
