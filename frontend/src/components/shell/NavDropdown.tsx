import { NavLink } from "react-router-dom";
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { ShellMenuItemLabel } from "./ShellMenuItemLabel";
import { shellNavLinkClass } from "./shellNavLinkClass";
import {
  ShellMenuDivider,
  ShellMenuHeading,
  ShellMenuPanel,
} from "./ShellMenuPanel";

export type NavDropdownEntry = {
  to: string;
  label: string;
  icon: string;
  external?: boolean;
};

export function NavDropdown({
  label,
  icon,
  menuTitle,
  items,
}: {
  label: string;
  icon: string;
  menuTitle: string;
  items: NavDropdownEntry[];
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={cn(
            shellNavLinkClass(false),
            "w-full data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground",
          )}
          aria-label={label}
        >
          <i className={cn("far fa-fw w-5 text-center text-base", icon)} aria-hidden />
          <span className="min-w-0 flex-1 truncate text-left">{label}</span>
          <i className="far fa-chevron-right flex-none text-xs opacity-60" aria-hidden />
        </button>
      </DropdownMenuTrigger>
      <ShellMenuPanel anchor="right start">
        <ShellMenuHeading icon={icon}>{menuTitle}</ShellMenuHeading>
        <ShellMenuDivider />
        {items.map((item) => (
          <DropdownMenuItem key={`${item.to}-${item.label}`} className="p-0 focus:bg-transparent" asChild>
            {item.external ? (
              <a
                href={item.to}
                target="_blank"
                rel="noopener noreferrer"
                className="menu-item inactive"
              >
                <ShellMenuItemLabel icon={item.icon}>{item.label}</ShellMenuItemLabel>
              </a>
            ) : (
              <NavLink to={item.to} className="menu-item inactive">
                <ShellMenuItemLabel icon={item.icon}>{item.label}</ShellMenuItemLabel>
              </NavLink>
            )}
          </DropdownMenuItem>
        ))}
      </ShellMenuPanel>
    </DropdownMenu>
  );
}
