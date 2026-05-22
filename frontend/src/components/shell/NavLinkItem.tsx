import { NavLink } from "react-router-dom";
import { cn } from "@/lib/utils";
import { shellNavLinkClass } from "./shellNavLinkClass";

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
}: {
  to: string;
  label: string;
  icon: string;
  end?: boolean;
  external?: boolean;
  bottom?: boolean;
}) {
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
      className={({ isActive }) => shellNavLinkClass(isActive)}
    >
      <NavLinkInner label={label} icon={icon} />
    </NavLink>
  );
}
