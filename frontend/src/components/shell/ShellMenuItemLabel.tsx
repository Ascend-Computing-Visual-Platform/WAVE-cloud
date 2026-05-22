import type { ReactNode } from "react";

/** 弹出菜单项：左侧小图标 + 文案（使用 far，与免费 Font Awesome 一致） */
export function ShellMenuItemLabel({
  icon,
  children,
}: {
  icon: string;
  children: ReactNode;
}) {
  return (
    <span className="menu-item-label flex min-w-0 flex-1 flex-row items-center gap-2">
      <i className={`far ${icon} fa-fw menu-item-icon shrink-0`} aria-hidden />
      <span className="min-w-0 flex-1 pt-0.5">{children}</span>
    </span>
  );
}
