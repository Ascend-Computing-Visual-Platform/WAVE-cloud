import { useEffect, useState } from "react";
import { Menu, MenuButton, MenuItem } from "@headlessui/react";
import { listWorkspaces } from "@/api/workspaces";
import type { WorkspaceSummary } from "@/types/workspace";
import { ShellMenuItemLabel } from "./ShellMenuItemLabel";
import {
  ShellMenuDivider,
  ShellMenuHeading,
  ShellMenuPanel,
} from "./ShellMenuPanel";

const STORAGE_KEY = "active_workspace_slug";

// eslint-disable-next-line react-refresh/only-export-components
export function getActiveWorkspaceId(): string | null {
  return localStorage.getItem(STORAGE_KEY);
}

// eslint-disable-next-line react-refresh/only-export-components
export function setActiveWorkspaceId(slug: string) {
  localStorage.setItem(STORAGE_KEY, slug);
}

export function WorkspaceSwitcher() {
  const [workspaces, setWorkspaces] = useState<WorkspaceSummary[]>([]);
  const [activeSlug, setActiveSlug] = useState<string | null>(() => getActiveWorkspaceId());

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const list = await listWorkspaces();
        if (cancelled) return;
        setWorkspaces(list);
        if (list.length && !activeSlug) {
          const first = list[0]!.slug;
          setActiveWorkspaceId(first);
          setActiveSlug(first);
        }
      } catch {
        if (!cancelled) setWorkspaces([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeSlug]);

  const active = workspaces.find((w) => w.slug === activeSlug) ?? workspaces[0];

  function selectWorkspace(slug: string) {
    setActiveWorkspaceId(slug);
    setActiveSlug(slug);
  }

  return (
    <Menu as="div" className="headless-menu workspaceSwitcher group relative h-14 w-full">
      <MenuButton className="workspaceSwitcherControl group w-full focus:outline-none focus:ring-0">
        <i className="far fa-arrow-up-arrow-down workspaceChevron flex-none text-xs text-gray-200 group-hover:text-white" />
        <div className="workspaceInfo min-w-0 flex-1 flex-col gap-1 font-sans">
          <div className="flex flex-row items-center gap-1.5">
            <span className="truncate text-sm font-medium text-white">
              {active?.name ?? "工作区"}
            </span>
          </div>
          <div className="flex flex-row items-center gap-1">
            <span className="whitespace-nowrap text-left text-[10px] font-normal text-gray-200">
              {active?.plan ?? "Free"}
            </span>
            <span className="text-[10px] text-gray-200">•</span>
            <span className="whitespace-nowrap text-left text-[10px] font-normal text-gray-200">
              {active?.member_count ?? 1} 成员
            </span>
          </div>
        </div>
        <i className="workspaceTrailingChevron far fa-arrow-down-arrow-up hidden flex-none pt-1 text-xs text-gray-200 group-hover:text-white md:inline" />
      </MenuButton>
      {workspaces.length > 0 && (
        <ShellMenuPanel anchor="right start">
          <ShellMenuHeading icon="fa-arrow-up-arrow-down">切换工作区</ShellMenuHeading>
          <ShellMenuDivider />
          {workspaces.map((w) => (
            <MenuItem key={w.id}>
              <button
                type="button"
                className={`menu-item inactive w-full text-left${
                  w.slug === activeSlug ? " font-medium text-gray-900" : ""
                }`}
                onClick={() => selectWorkspace(w.slug)}
              >
                <ShellMenuItemLabel icon={w.slug === activeSlug ? "fa-check" : "fa-building"}>
                  {w.name}
                </ShellMenuItemLabel>
              </button>
            </MenuItem>
          ))}
        </ShellMenuPanel>
      )}
    </Menu>
  );
}
