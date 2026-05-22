import { useCallback, useEffect, useState } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { createWorkspace, listWorkspaces } from "@/api/workspaces";
import type { WorkspaceSummary } from "@/types/workspace";
import { toast } from "sonner";

const STORAGE_KEY = "active_workspace_slug";

// eslint-disable-next-line react-refresh/only-export-components
export function getActiveWorkspaceId(): string | null {
  return localStorage.getItem(STORAGE_KEY);
}

// eslint-disable-next-line react-refresh/only-export-components
export function setActiveWorkspaceId(slug: string) {
  localStorage.setItem(STORAGE_KEY, slug);
}

function memberLabel(count: number): string {
  return count === 1 ? "1 位成员" : `${count} 位成员`;
}

export function WorkspaceSwitcher() {
  const [workspaces, setWorkspaces] = useState<WorkspaceSummary[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);
  const [activeSlug, setActiveSlug] = useState<string | null>(() => getActiveWorkspaceId());

  const loadWorkspaces = useCallback(async () => {
    try {
      const list = await listWorkspaces();
      setWorkspaces(list);
      const stored = getActiveWorkspaceId();
      const valid = stored && list.some((w) => w.slug === stored);
      if (list.length && !valid) {
        const first = list[0]!.slug;
        setActiveWorkspaceId(first);
        setActiveSlug(first);
      }
      return list;
    } catch {
      setWorkspaces([]);
      return [];
    }
  }, []);

  useEffect(() => {
    void loadWorkspaces();
  }, [loadWorkspaces]);

  const active = workspaces.find((w) => w.slug === activeSlug) ?? workspaces[0];

  function selectWorkspace(slug: string) {
    setActiveWorkspaceId(slug);
    setActiveSlug(slug);
    setMenuOpen(false);
  }

  async function onCreateWorkspace() {
    const name = newName.trim();
    if (!name) return;
    setCreating(true);
    try {
      const ws = await createWorkspace(name);
      await loadWorkspaces();
      selectWorkspace(ws.slug);
      setNewName("");
      setCreateOpen(false);
      toast.success("工作区已创建");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "创建失败");
    } finally {
      setCreating(false);
    }
  }

  return (
    <>
      <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="workspaceSwitcherControl group mx-2 flex h-auto min-h-14 w-[calc(100%-1rem)] rounded-[var(--radius-lg)] px-3 py-2 text-left transition-colors hover:bg-[var(--state-hover)] focus:outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-[var(--state-hover)]"
          >
            <i
              className="far fa-arrow-up-arrow-down workspaceChevron flex-none text-sm text-muted-foreground"
              aria-hidden
            />
            <div className="workspaceInfo min-w-0 flex flex-1 flex-col gap-0.5 font-sans">
              <span className="truncate text-sm font-medium text-foreground">
                {active?.name ?? "工作区"}
              </span>
              <span className="text-xs text-muted-foreground">
                {active?.plan ?? "Free"} · {memberLabel(active?.member_count ?? 1)}
              </span>
            </div>
            <i
              className="workspaceTrailingChevron far fa-chevron-down hidden flex-none text-xs text-muted-foreground md:inline"
              aria-hidden
            />
          </button>
        </DropdownMenuTrigger>

        <DropdownMenuContent
          side="right"
          align="start"
          sideOffset={8}
          className={cn(
            "menu-container workspace-switcher-panel z-50 max-h-[80vh] w-80 overflow-hidden rounded-[var(--radius-lg)] border border-border bg-popover p-0 text-popover-foreground shadow-[var(--elevation-2)] ring-0",
          )}
        >
          <div className="workspaceList" role="none">
            <div className="sticky top-0 z-10 border-b border-border bg-popover" role="none">
              <div
                className="flex w-full cursor-default flex-row items-center justify-between gap-2 p-2"
                role="none"
              >
                <span
                  className="flex h-8 flex-none items-center pl-2 text-xs font-medium text-muted-foreground"
                  role="none"
                >
                  你的工作区
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="shrink-0 rounded-full text-muted-foreground"
                  aria-label="新建工作区"
                  onClick={() => {
                    setMenuOpen(false);
                    setCreateOpen(true);
                  }}
                >
                  <i className="far fa-plus text-xs" aria-hidden />
                </Button>
              </div>
            </div>

            <ScrollArea className="max-h-[min(60vh,24rem)]">
              <div className="relative py-1" role="none">
                {workspaces.length === 0 ? (
                  <p className="px-4 py-6 text-center text-sm text-muted-foreground">
                    暂无工作区
                  </p>
                ) : (
                  workspaces.map((w) => {
                    const selected = w.slug === (activeSlug ?? active?.slug);
                    return (
                      <button
                        key={w.id}
                        type="button"
                        role="menuitem"
                        className={cn(
                          "workspaceItem relative block w-full px-3 py-2.5 text-left transition-colors",
                          selected
                            ? "workspaceItemSelected bg-secondary text-secondary-foreground"
                            : "hover:bg-[var(--state-hover)]",
                        )}
                        onClick={() => selectWorkspace(w.slug)}
                      >
                        <div className="workspaceInfo max-w-full pr-8">
                          <span
                            className={cn(
                              "workspaceName block truncate text-sm",
                              selected ? "font-medium" : "font-normal text-foreground",
                            )}
                          >
                            {w.name}
                          </span>
                          <div className="workspaceMetadata mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                            <div className="workspacePlan flex items-center gap-1">
                              <i
                                className="far fa-globe planIcon text-[0.7rem] opacity-80"
                                aria-hidden
                              />
                              <span>{w.plan}</span>
                            </div>
                            <div className="workspaceMembers flex items-center gap-1">
                              <i className="far fa-users text-[0.7rem] opacity-80" aria-hidden />
                              <span>{memberLabel(w.member_count)}</span>
                            </div>
                          </div>
                        </div>
                        {selected ? (
                          <i
                            className="far fa-check absolute right-4 top-1/2 -translate-y-1/2 text-sm text-primary"
                            aria-hidden
                          />
                        ) : null}
                      </button>
                    );
                  })
                )}
              </div>
            </ScrollArea>
          </div>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>新建工作区</DialogTitle>
          </DialogHeader>
          <div className="grid gap-2 py-2">
            <Label htmlFor="ws-name">名称</Label>
            <Input
              id="ws-name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="我的工作区"
              onKeyDown={(e) => {
                if (e.key === "Enter") void onCreateWorkspace();
              }}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              取消
            </Button>
            <Button disabled={creating || !newName.trim()} onClick={() => void onCreateWorkspace()}>
              {creating ? "创建中…" : "创建"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
