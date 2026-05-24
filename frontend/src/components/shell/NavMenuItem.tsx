import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { DropdownMenu, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { ShellListMenuItem } from "./ShellListMenuItem";
import { ShellMenuPanel, ShellMenuScroll } from "./ShellMenuPanel";
import { shellNavLinkClass } from "./shellNavLinkClass";
import type { NavSubItemConfig } from "./shellNavConfig";

function isSubItemActive(
  item: NavSubItemConfig,
  pathname: string,
  search: string,
): boolean {
  const [path, query = ""] = item.to.split("?");
  if (pathname !== path) return false;
  const normalizedSearch = search.startsWith("?") ? search.slice(1) : search;
  if (!query) {
    return normalizedSearch === "" || normalizedSearch === "tab=my-models";
  }
  const expected = new URLSearchParams(query);
  const current = new URLSearchParams(normalizedSearch);
  if (expected.get("tab") === "my-models" || expected.get("tab") === "overview") {
    const currentTab = current.get("tab");
    const defaultTab = expected.get("tab")!;
    return !currentTab || currentTab === defaultTab;
  }
  for (const [key, value] of expected) {
    if (current.get(key) !== value) return false;
  }
  return true;
}

function isNavMenuActive(
  pathname: string,
  search: string,
  matchPaths: string[] | undefined,
  items: NavSubItemConfig[],
): boolean {
  if (matchPaths?.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return true;
  }
  return items.some((item) => isSubItemActive(item, pathname, search));
}

export function NavMenuItem({
  label,
  icon,
  items,
  matchPaths,
}: {
  label: string;
  icon: string;
  items: NavSubItemConfig[];
  matchPaths?: string[];
}) {
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const active = isNavMenuActive(
    location.pathname,
    location.search,
    matchPaths,
    items,
  );

  useEffect(() => {
    queueMicrotask(() => {
      setOpen(false);
    });
  }, [location.pathname, location.search]);

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={cn(shellNavLinkClass(active || open), "group")}
          aria-haspopup="menu"
          aria-expanded={open}
        >
          <i className={cn("far fa-fw w-5 text-center text-base", icon)} aria-hidden />
          <span className="min-w-0 flex-1 truncate text-left">{label}</span>
          <i
            className="far fa-chevron-right ml-auto shrink-0 text-xs text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-data-[state=open]:opacity-100"
            aria-hidden
          />
        </button>
      </DropdownMenuTrigger>
      <ShellMenuPanel
        anchor="right start"
        variant="compact"
        className="!min-w-[200px] !max-w-[250px]"
      >
        <ShellMenuScroll>
          {items.map((item) => (
            <ShellListMenuItem
              key={item.to}
              to={item.to}
              icon={item.icon}
              label={item.label}
              active={isSubItemActive(item, location.pathname, location.search)}
            />
          ))}
        </ShellMenuScroll>
      </ShellMenuPanel>
    </DropdownMenu>
  );
}
