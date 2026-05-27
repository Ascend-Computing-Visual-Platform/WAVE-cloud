import type { ReactNode } from "react";
import { NavLink } from "react-router-dom";
import { cn } from "@/lib/utils";
import { shellListItemClass, shellMenuIcon, shellMenuIconClass } from "./shellNavLinkClass";

type ShellListMenuItemProps = {
  icon: string;
  label: ReactNode;
  active?: boolean;
  disabled?: boolean;
  danger?: boolean;
  className?: string;
} & (
  | { to: string; href?: never; onClick?: never; external?: boolean }
  | { href: string; to?: never; onClick?: never; external?: boolean }
  | { onClick: () => void; to?: never; href?: never; external?: never }
);

export function ShellListMenuItem({
  icon,
  label,
  to,
  href,
  onClick,
  external,
  active,
  disabled,
  danger,
  className,
}: ShellListMenuItemProps) {
  const iconEl = (
    <i className={cn(shellMenuIcon(icon), shellMenuIconClass(danger))} aria-hidden />
  );
  const labelEl = <span className="min-w-0 flex-1 truncate">{label}</span>;

  if (to) {
    return (
      <NavLink
        to={to}
        role="menuitem"
        className={({ isActive }) =>
          shellListItemClass({ active: active ?? isActive, disabled, danger, className })
        }
      >
        {iconEl}
        {labelEl}
      </NavLink>
    );
  }

  if (href) {
    return (
      <a
        href={href}
        role="menuitem"
        className={shellListItemClass({ active, disabled, danger, className })}
        {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      >
        {iconEl}
        {labelEl}
      </a>
    );
  }

  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      className={shellListItemClass({ active, disabled, danger, className })}
      onClick={onClick}
    >
      {iconEl}
      {labelEl}
    </button>
  );
}
