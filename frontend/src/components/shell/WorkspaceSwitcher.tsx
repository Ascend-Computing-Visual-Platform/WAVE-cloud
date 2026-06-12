import { forwardRef, type ButtonHTMLAttributes } from "react";
import { useTranslation } from "react-i18next";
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
import { MotionSlide } from "@/components/ui/motion";
import { MotionRippleLayer } from "@/components/ui/motion/MotionRippleLayer";
import { MotionStateLayer } from "@/components/ui/motion/MotionStateLayer";
import { useMotionPressable } from "@/components/ui/motion/useMotionPressable";
import {
  motionPressScaleClass,
  motionRippleContainerClass,
  motionSurfaceStateLayerClass,
} from "@/components/ui/motion/motionPresets";
import { useIsMobile } from "@/hooks/useMediaQuery";
import { cn } from "@/lib/utils";

const triggerClassName =
  "shell-workspace-switcher group/motion isolate flex h-auto min-h-12 w-full min-w-0 max-w-full items-center gap-2 rounded-[var(--radius-lg)] px-2.5 py-2 text-left hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:text-foreground";

type WorkspaceSwitcherTriggerButtonProps = {
  active: ReturnType<typeof useWorkspaceSwitcher>["active"];
  menuOpen?: boolean;
  chevronClassName?: string;
  asDropdownTrigger?: boolean;
} & ButtonHTMLAttributes<HTMLButtonElement>;

const WorkspaceSwitcherTriggerButton = forwardRef<HTMLButtonElement, WorkspaceSwitcherTriggerButtonProps>(
  function WorkspaceSwitcherTriggerButton(
    { active, menuOpen, chevronClassName, asDropdownTrigger = false, className, onPointerDown, ...rest },
    ref,
  ) {
    const { t } = useTranslation("workspace");
    const {
      enabled: rippleEnabled,
      ripples,
      onPointerDown: rippleOnPointerDown,
      onPointerUp: rippleOnPointerUp,
      onPointerLeave: rippleOnPointerLeave,
      onPointerCancel: rippleOnPointerCancel,
      pressProps,
      color: rippleColor,
    } = useMotionPressable({ color: "var(--foreground)" });

    return (
      <button
        ref={ref}
        type="button"
        className={cn(
          triggerClassName,
          motionRippleContainerClass,
          motionPressScaleClass,
          menuOpen && !asDropdownTrigger && "text-foreground",
          className,
        )}
        aria-label={active?.name ?? t("switcher.switchWorkspace")}
        aria-expanded={menuOpen}
        aria-haspopup="menu"
        {...pressProps}
        onPointerDown={(event) => {
          rippleOnPointerDown(event);
          onPointerDown?.(event);
        }}
        onPointerUp={rippleOnPointerUp}
        onPointerLeave={rippleOnPointerLeave}
        onPointerCancel={rippleOnPointerCancel}
        {...rest}
      >
        <MotionStateLayer className={motionSurfaceStateLayerClass} />
        <i
          className="shell-workspace-switcher-icon far fa-arrows-up-down shrink-0 text-sm text-muted-foreground"
          aria-hidden
        />
        <span className="shell-nav-link-text shell-workspace-switcher-body flex min-w-0 flex-1 flex-col gap-0.5 font-sans">
          <span className="truncate text-sm font-medium text-foreground">
            {active?.name ?? t("defaultWorkspaceName")}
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
        {rippleEnabled ? (
          <MotionRippleLayer ripples={ripples} color={rippleColor} />
        ) : null}
      </button>
    );
  },
);

export function WorkspaceSwitcher() {
  const { t } = useTranslation("workspace");
  const { t: tc } = useTranslation("common");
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
          <DialogTitle>{t("switcher.createTitle")}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-2 py-2">
          <Label htmlFor="ws-name">{tc("name")}</Label>
          <Input
            id="ws-name"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder={t("switcher.namePlaceholder")}
            onKeyDown={(e) => {
              if (e.key === "Enter") void onCreateWorkspace();
            }}
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setCreateOpen(false)}>
            {tc("cancel")}
          </Button>
          <Button disabled={creating || !newName.trim()} onClick={() => void onCreateWorkspace()}>
            {creating ? tc("creating") : tc("create")}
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
            chevronClassName={cn(
              "motion-pressable-transform transition-transform",
              menuOpen && "rotate-180",
            )}
          />
          {menuOpen ? (
            <MotionSlide direction="top" duration="short">
              <div
                className="menu-container menu-container--shell menu-container--wide mx-1.5 mt-1 w-[calc(100%-0.75rem)]"
                role="menu"
              >
                <WorkspaceSwitcherPanel
                  {...panelProps}
                  listClassName="max-h-[min(16rem,50vh)]"
                />
              </div>
            </MotionSlide>
          ) : null}
        </div>
        {createDialog}
      </>
    );
  }

  return (
    <>
      <ShellNavTooltip label={active?.name ?? t("switcher.switchWorkspace")}>
        <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
          <DropdownMenuTrigger asChild>
            <WorkspaceSwitcherTriggerButton
              active={active}
              chevronClassName="hidden md:inline"
              asDropdownTrigger
            />
          </DropdownMenuTrigger>
          <ShellMenuPanel anchor="right start">
            <MotionSlide direction="left" duration="short">
              <WorkspaceSwitcherPanel {...panelProps} />
            </MotionSlide>
          </ShellMenuPanel>
        </DropdownMenu>
      </ShellNavTooltip>

      {createDialog}
    </>
  );
}
