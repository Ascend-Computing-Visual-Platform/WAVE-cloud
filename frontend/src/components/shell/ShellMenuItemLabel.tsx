import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { shellMenuIcon, shellMenuIconClass } from "./shellNavLinkClass";

/** 弹出菜单项：左侧 Solid 图标 + 文案（父级须为 shellMenuRowClass 的 flex 行） */
export function ShellMenuItemLabel({
  icon,
  children,
  danger,
}: {
  icon: string;
  children: ReactNode;
  danger?: boolean;
}) {
  return (
    <>
      <i className={cn(shellMenuIcon(icon), shellMenuIconClass(danger))} aria-hidden />
      <span className="min-w-0 flex-1 truncate whitespace-nowrap">{children}</span>
    </>
  );
}
