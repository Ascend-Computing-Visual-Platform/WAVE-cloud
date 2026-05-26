import { DropdownMenu, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ShellMenuPanel, ShellMenuPanelHeader, ShellMenuScroll } from "./ShellMenuPanel";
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
import {
  workspaceSwitcherItemClass,
  workspaceSwitcherMetaClass,
  workspaceSwitcherTitleClass,
} from "./shellNavLinkClass";
import { ShellNavTooltip } from "./ShellNavRailUi";
import { useWorkspaceSwitcher } from "./useWorkspaceSwitcher";

function memberLabel(count: number): string {
  return count === 1 ? "1 位成员" : `${count} 位成员`;
}

export function WorkspaceSwitcher() {
  const {
    workspaces,
    menuOpen,
    setMenuOpen,
    createOpen,
    setCreateOpen,
    newName,
    setNewName,
    creating,
    activeSlug,
    active,
    selectWorkspace,
    onCreateWorkspace,
  } = useWorkspaceSwitcher();

  return (
    <>
      <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
        <ShellNavTooltip label={active?.name ?? "切换工作区"}>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="shell-workspace-switcher group mx-1.5 flex h-auto min-h-12 w-[calc(100%-0.75rem)] items-center gap-2 rounded-[var(--radius-lg)] px-2.5 py-2 text-left transition-colors hover:bg-[var(--state-hover)] focus:outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-[var(--state-hover)]"
              aria-label={active?.name ?? "切换工作区"}
            >
              <i
                className="shell-workspace-switcher-icon far fa-arrows-up-down shrink-0 text-sm text-muted-foreground"
                aria-hidden
              />
              <span className="shell-nav-link-text shell-workspace-switcher-body flex min-w-0 flex-1 flex-col gap-0.5 font-sans">
                <span className="truncate text-sm font-medium text-foreground">
                  {active?.name ?? "工作区"}
                </span>
                <span className="text-xs text-muted-foreground">
                  {active?.plan ?? "Free"} · {memberLabel(active?.member_count ?? 1)}
                </span>
              </span>
              <i
                className="shell-nav-trailing far fa-chevron-down hidden shrink-0 text-xs text-muted-foreground md:inline"
                aria-hidden
              />
            </button>
          </DropdownMenuTrigger>
        </ShellNavTooltip>

        <ShellMenuPanel anchor="right start">
          <ShellMenuPanelHeader
            title="你的工作区"
            action={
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
            }
          />

          <ShellMenuScroll>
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
                    <span className={workspaceSwitcherTitleClass(selected)}>{w.name}</span>
                    <span className={workspaceSwitcherMetaClass}>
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
          </ShellMenuScroll>
        </ShellMenuPanel>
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
