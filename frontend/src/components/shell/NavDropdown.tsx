import { Menu, MenuButton, MenuItem, MenuItems } from "@headlessui/react";
import { NavLink } from "react-router-dom";

export type NavDropdownEntry = { to: string; label: string };

export function NavDropdown({
  label,
  icon,
  items,
}: {
  label: string;
  icon: string;
  items: NavDropdownEntry[];
}) {
  return (
    <Menu as="div" className="relative w-full px-0.5">
      <MenuButton className="group flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-gray-300 transition-colors hover:bg-nav-item-hover hover:text-white data-[open]:bg-nav-item-hover data-[open]:text-white">
        <span className="relative flex w-4 justify-center">
          <i className={`far fa-fw ${icon} text-xs`} />
        </span>
        <span className="flex-1 truncate text-left">{label}</span>
        <i className="far fa-chevron-right pt-0.5 text-[10px] text-gray-400 group-hover:text-white" />
      </MenuButton>
      <MenuItems
        anchor="right start"
        className="z-50 ml-2 min-w-[180px] rounded-lg border border-gray-700 bg-gray-900 py-1 shadow-xl focus:outline-none"
      >
        {items.map((item) => (
          <MenuItem key={item.to}>
            {({ focus }) => (
              <NavLink
                to={item.to}
                className={`block px-3 py-2 text-sm ${
                  focus ? "bg-nav-item-hover text-white" : "text-gray-200"
                }`}
              >
                {item.label}
              </NavLink>
            )}
          </MenuItem>
        ))}
      </MenuItems>
    </Menu>
  );
}
