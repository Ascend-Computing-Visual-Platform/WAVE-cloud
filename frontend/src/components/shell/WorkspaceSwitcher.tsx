import { useEffect, useState } from "react";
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
import {
  getActiveWorkspaceId,
  setActiveWorkspaceId,
} from "./workspaceActiveStorage";
import { workspaceSwitcherItemClass } from "./shellNavLinkClass";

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

  useEffect(() => {
    let cancelled = false;
    void listWorkspaces()
      .then((list) => {
        if (cancelled) return;
        setWorkspaces(list);
        const stored = getActiveWorkspaceId();
        const valid = stored && list.some((w) => w.slug === stored);
        if (list.length && !valid) {
          const first = list[0]!.slug;
          setActiveWorkspaceId(first);
          setActiveSlug(first);
        }
      })
      .catch(() => {
        if (!cancelled) setWorkspaces([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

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
      const list = await listWorkspaces();
      setWorkspaces(list);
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
            className="group mx-2 flex h-auto min-h-14 w-[calc(100%-1rem)] items-center gap-2 rounded-[var(--radius-lg)] px-3 py-2 text-left transition-colors hover:bg-[var(--state-hover)] focus:outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-[var(--state-hover)]"
          >
            <i
              className="far fa-arrow-up-arrow-down shrink-0 text-sm text-muted-foreground"
              aria-hidden
            />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5 font-sans">
              <span className="truncate text-sm font-medium text-foreground">
                {active?.name ?? "工作区"}
              </span>
              <span className="text-xs text-muted-foreground">
                {active?.plan ?? "Free"} · {memberLabel(active?.member_count ?? 1)}
              </span>
            </span>
            <i
              className="far fa-chevron-down hidden shrink-0 text-xs text-muted-foreground md:inline"
              aria-hidden
            />
          </button>
        </DropdownMenuTrigger>

        <DropdownMenuContent
          side="right"
          align="start"
          sideOffset={8}
          className={cn(
            "menu-container z-50 max-h-[80vh] w-80 overflow-hidden rounded-[var(--radius-lg)] border border-border bg-popover p-0 text-popover-foreground shadow-none ring-0",
          )}
        >
          <header className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-border bg-popover p-2">
            <span className="flex h-8 items-center pl-2 text-xs font-medium text-muted-foreground">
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
          </header>

          <ScrollArea className="max-h-[min(60vh,24rem)] w-full">
            <div className="box-border px-2 py-1">
              {workspaces.length === 0 ? (
                <p className="px-4 py-6 text-center text-sm text-muted-foreground">暂无工作区</p>
              ) : (
                workspaces.map((w) => {
                  const selected = w.slug === (activeSlug ?? active?.slug);
                  return (
                    <button
                      key={w.id}
                      type="button"
                      role="menuitem"
                      aria-current={selected ? "true" : undefined}
                      className={workspaceSwitcherItemClass(selected)}
                      onClick={() => selectWorkspace(w.slug)}
                    >
                      <span
                        className={cn(
                          "block truncate pr-8 text-sm",
                          selected
                            ? "font-medium text-secondary-foreground"
                            : "font-normal text-foreground",
                        )}
                      >
                        {w.name}
                      </span>
                      <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          <i className="far fa-globe text-[0.7rem] opacity-80" aria-hidden />
                          {w.plan}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <i className="far fa-users text-[0.7rem] opacity-80" aria-hidden />
                          {memberLabel(w.member_count)}
                        </span>
                      </span>
                      {selected ? (
                        <i
                          className="far fa-check absolute top-1/2 right-2 -translate-y-1/2 text-sm text-primary"
                          aria-hidden
                        />
                      ) : null}
                    </button>
                  );
                })
              )}
            </div>
          </ScrollArea>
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
