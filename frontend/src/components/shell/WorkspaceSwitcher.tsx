import { forwardRef, type ButtonHTMLAttributes } from "react";
import { DropdownMenu, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ShellMenuPanel } from "./ShellMenuPanel";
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
import { ShellNavTooltip } from "./ShellNavRailUi";
import { useWorkspaceSwitcher } from "./useWorkspaceSwitcher";
import { WorkspaceSwitcherPanel } from "./WorkspaceSwitcherPanel";
import { workspaceMemberLabel } from "./workspaceMemberLabel";
import { useIsMobile } from "@/hooks/useMediaQuery";
import { cn } from "@/lib/utils";

const triggerClassName =
  "shell-workspace-switcher group mx-1.5 flex h-auto min-h-12 w-[calc(100%-0.75rem)] items-center gap-2 rounded-[var(--radius-lg)] px-2.5 py-2 text-left transition-colors hover:bg-[var(--state-hover)] focus:outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-[var(--state-hover)]";

type WorkspaceSwitcherTriggerButtonProps = {
  active: ReturnType<typeof useWorkspaceSwitcher>["active"];
  menuOpen?: boolean;
  chevronClassName?: string;
  asDropdownTrigger?: boolean;
} & ButtonHTMLAttributes<HTMLButtonElement>;

const WorkspaceSwitcherTriggerButton = forwardRef<HTMLButtonElement, WorkspaceSwitcherTriggerButtonProps>(
  function WorkspaceSwitcherTriggerButton(
    { active, menuOpen, chevronClassName, asDropdownTrigger = false, className, ...rest },
    ref,
  ) {
    return (
      <button
        ref={ref}
        type="button"
        className={cn(triggerClassName, menuOpen && !asDropdownTrigger && "bg-[var(--state-hover)]", className)}
        aria-label={active?.name ?? "切换工作区"}
        aria-expanded={menuOpen}
        aria-haspopup="menu"
        {...rest}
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
            {active?.plan ?? "Free"} · {workspaceMemberLabel(active?.member_count ?? 1)}
          </span>
        </span>
        <i
          className={cn(
            "shell-nav-trailing far fa-chevron-down shrink-0 text-xs text-muted-foreground",
            chevronClassName,
          )}
          aria-hidden
        />
      </button>
    );
  },
);

export function WorkspaceSwitcher() {
  const isMobile = useIsMobile();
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

  const openCreateDialog = () => {
    setMenuOpen(false);
    setCreateOpen(true);
  };

  const panelProps = {
    workspaces,
    activeSlug,
    active,
    onSelect: selectWorkspace,
    onCreateClick: openCreateDialog,
  };

  const createDialog = (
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
  );

  if (isMobile) {
    return (
      <>
        <div className="shell-workspace-group-mobile w-full">
          <WorkspaceSwitcherTriggerButton
            active={active}
            menuOpen={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
            chevronClassName={cn("transition-transform duration-200", menuOpen && "rotate-180")}
          />
          {menuOpen ? (
            <div
              className="menu-container menu-container--shell menu-container--wide mx-1.5 mt-1 w-[calc(100%-0.75rem)] animate-in fade-in-0 slide-in-from-top-1 duration-200"
              role="menu"
            >
              <WorkspaceSwitcherPanel
                {...panelProps}
                listClassName="max-h-[min(16rem,50vh)] overflow-y-auto"
              />
            </div>
          ) : null}
        </div>
        {createDialog}
      </>
    );
  }

  return (
    <>
      <ShellNavTooltip label={active?.name ?? "切换工作区"}>
        <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
          <DropdownMenuTrigger asChild>
            <WorkspaceSwitcherTriggerButton
              active={active}
              chevronClassName="hidden md:inline"
              asDropdownTrigger
            />
          </DropdownMenuTrigger>
          <ShellMenuPanel anchor="right start">
            <WorkspaceSwitcherPanel {...panelProps} />
          </ShellMenuPanel>
        </DropdownMenu>
      </ShellNavTooltip>

      {createDialog}
    </>
  );
}
