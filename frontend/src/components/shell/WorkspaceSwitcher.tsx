import { useEffect, useState } from "react";
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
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
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="workspaceSwitcherControl group mx-2 flex h-auto min-h-14 w-[calc(100%-1rem)] rounded-[var(--radius-lg)] px-3 py-2 text-left transition-colors hover:bg-[var(--state-hover)] focus:outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-[var(--state-hover)]"
        >
          <i className="far fa-arrow-up-arrow-down workspaceChevron flex-none text-sm text-muted-foreground" />
          <div className="workspaceInfo min-w-0 flex flex-1 flex-col gap-0.5 font-sans">
            <span className="truncate text-sm font-medium text-foreground">
              {active?.name ?? "工作区"}
            </span>
            <span className="text-xs text-muted-foreground">
              {active?.plan ?? "Free"} · {active?.member_count ?? 1} 成员
            </span>
          </div>
          <i className="workspaceTrailingChevron far fa-chevron-down hidden flex-none text-xs text-muted-foreground md:inline" />
        </button>
      </DropdownMenuTrigger>
      {workspaces.length > 0 && (
        <ShellMenuPanel anchor="right start">
          <ShellMenuHeading icon="fa-arrow-up-arrow-down">切换工作区</ShellMenuHeading>
          <ShellMenuDivider />
          {workspaces.map((w) => (
            <DropdownMenuItem
              key={w.id}
              className="p-0 focus:bg-transparent"
              onSelect={() => selectWorkspace(w.slug)}
            >
              <span
                className={cn(
                  "menu-item inactive w-full",
                  w.slug === activeSlug && "font-medium text-foreground",
                )}
              >
                <ShellMenuItemLabel icon={w.slug === activeSlug ? "fa-check" : "fa-building"}>
                  {w.name}
                </ShellMenuItemLabel>
              </span>
            </DropdownMenuItem>
          ))}
        </ShellMenuPanel>
      )}
    </DropdownMenu>
  );
}
