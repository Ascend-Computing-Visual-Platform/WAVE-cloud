import { MenuItems } from "@headlessui/react";
import type { ReactNode } from "react";

type Anchor =
  | "bottom"
  | "bottom end"
  | "bottom start"
  | "left"
  | "left end"
  | "left start"
  | "right"
  | "right end"
  | "right start"
  | "top"
  | "top end"
  | "top start";

export function ShellMenuPanel({
  children,
  anchor = "right start",
}: {
  children: ReactNode;
  anchor?: Anchor;
}) {
  return (
    <MenuItems anchor={anchor} className="menu-container focus:outline-none">
      {children}
    </MenuItems>
  );
}

export function ShellMenuDivider() {
  return <div className="dividers" role="none" />;
}

export function ShellMenuHeading({
  children,
  icon,
}: {
  children: ReactNode;
  icon?: string;
}) {
  return (
    <div className="menu-item-heading flex items-center gap-2" role="none">
      {icon ? (
        <i className={`far ${icon} fa-fw menu-item-icon shrink-0 opacity-70`} aria-hidden />
      ) : null}
      <span className="min-w-0 flex-1 truncate">{children}</span>
    </div>
  );
}

export function ShellMenuSectionTitle({ children }: { children: ReactNode }) {
  return (
    <div
      className="pointer-events-none px-3 py-2 pb-1 text-xs font-semibold text-gray-900"
      role="none"
    >
      {children}
    </div>
  );
}
