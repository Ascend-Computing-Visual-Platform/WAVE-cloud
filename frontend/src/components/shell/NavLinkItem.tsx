import { NavLink } from "react-router-dom";
import { cn } from "@/lib/utils";

export const shellNavLinkClass = (isActive: boolean, extra?: string) =>
  cn(
    "flex w-full items-center gap-3 rounded-full px-4 py-2.5 text-sm font-medium no-underline transition-colors",
    "text-muted-foreground hover:bg-[var(--state-hover)] hover:text-foreground",
    isActive && "bg-sidebar-accent text-sidebar-accent-foreground",
    extra,
  );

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
