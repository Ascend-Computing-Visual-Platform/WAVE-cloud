import { Menu, MenuButton, MenuItem } from "@headlessui/react";
import { NavLink } from "react-router-dom";
import { ShellMenuItemLabel } from "./ShellMenuItemLabel";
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
    <Menu as="div" className="headless-menu px-0.5 group relative hidden w-full md:flex">
      <MenuButton
        className="navLink desktop group relative w-full"
        aria-label={label}
      >
        <div className="linkLabel">
          <i
            className={`fa-regular fa-fw linkIcon ${icon} relative translate-y-0 scale-100 transition-all duration-200`}
          >
            <i
              className={`linkIconHover fa-regular ${icon} absolute left-0 top-0 opacity-0 transition duration-200 group-hover:opacity-50`}
            />
          </i>
          <span className="linkText">{label}</span>
        </div>
        <i className="far linkTrailingIcon fa-chevron-right fa-fw flex-none pt-0.5 text-[10px] text-gray-200 group-hover:text-white" />
      </MenuButton>
      <ShellMenuPanel anchor="right start">
        <ShellMenuHeading icon={icon}>{menuTitle}</ShellMenuHeading>
        <ShellMenuDivider />
        {items.map((item) => (
          <MenuItem key={`${item.to}-${item.label}`}>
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
          </MenuItem>
        ))}
      </ShellMenuPanel>
    </Menu>
  );
}
