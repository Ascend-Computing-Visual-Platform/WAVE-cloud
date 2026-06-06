import {
  m3,
  m3SegmentedItemActiveClassName,
  m3SegmentedItemClassName,
  m3SegmentedTrackClassName,
} from "@/lib/m3Classes";

/** 项目工作区 M3 表面与排版（共享条目见 `m3`） */
export const pe = {
  ...m3,
  iconFrame:
    "flex size-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface-container-high)] text-primary",
  /** 页面顶栏（sticky、无底部分割线；列表分割线见 listItem / m3Grid） */
  pageHeader:
    "sticky top-0 z-10 flex shrink-0 flex-wrap items-center gap-3 border-0 px-4 py-4 md:px-6 bg-card",
  segmentedTrack:
    "flex gap-0.5 rounded-[var(--radius-full)] bg-[var(--surface-container-highest)] p-1",
  segmentedItem:
    "flex flex-1 items-center justify-center gap-1.5 rounded-[var(--radius-full)] px-4 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-[var(--state-hover)]",
  segmentedItemActive:
    "bg-card text-foreground shadow-sm ring-1 ring-[var(--outline-variant)]",
  /** M3 紧凑分段控件（工具栏 / 子 Tab；与 m3SegmentedClasses 同源） */
  m3SegmentedTrack: m3SegmentedTrackClassName,
  m3SegmentedItem: m3SegmentedItemClassName,
  m3SegmentedItemActive: m3SegmentedItemActiveClassName,
  m3SwitchLabel: "text-xs font-medium leading-none text-muted-foreground",
  listItem:
    "relative flex w-full cursor-pointer flex-row items-start gap-3 border-t border-[var(--outline-variant)] px-4 py-4 text-left transition-colors hover:bg-[var(--state-hover)] lg:px-5",
  listItemActive:
    "bg-[var(--menu-list-item-active-bg)] text-[var(--menu-list-item-active-fg)]",
  filterChip:
    "inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--outline-variant)] bg-transparent px-2 py-0.5 text-[11px] font-medium text-muted-foreground",
  filterChipActive:
    "border-transparent bg-secondary text-secondary-foreground",
  /** 项目内导航抽屉 */
  sidebarAside:
    "hidden h-full min-h-0 w-full shrink-0 flex-col border-r border-[var(--outline-variant)] bg-[var(--surface-container-low)] md:flex md:w-[200px] lg:w-[220px]",
  sidebarHeader:
    "flex shrink-0 flex-col gap-3 bg-[var(--surface-container-low)] p-3",
  sidebarWorkspaceBack:
    "inline-flex min-h-10 min-w-0 max-w-full items-center gap-2 rounded-[var(--radius-full)] px-3 py-2 text-sm font-medium text-[var(--menu-list-item-fg)] transition-colors hover:bg-[var(--state-hover)] hover:text-[var(--menu-list-item-hover-fg)] active:bg-[var(--state-pressed)]",
  sidebarCover:
    "h-24 w-full shrink-0 overflow-hidden rounded-[var(--radius-lg)] bg-[var(--surface-container-high)] bg-cover bg-center bg-no-repeat ring-1 ring-inset ring-[var(--outline-variant)]",
  sidebarCoverEmpty:
    "flex h-24 w-full shrink-0 items-center justify-center rounded-[var(--radius-lg)] bg-[var(--surface-container-high)] ring-1 ring-inset ring-[var(--outline-variant)] text-primary/40",
  sidebarProjectRow:
    "flex min-w-0 items-center gap-0.5 border-t border-[var(--outline-variant)] pt-3",
  sidebarProjectTitle:
    "min-w-0 flex-1 cursor-copy select-none truncate text-sm font-medium leading-5 text-foreground",
  sidebarNav:
    "project-sidebar-scroll flex min-h-0 flex-1 flex-col gap-4 [scrollbar-gutter:stable]",
  sidebarSectionLabel: "px-3 py-0.5 text-xs font-medium text-muted-foreground",
  sidebarNavItem:
    "relative flex min-h-9 items-center gap-2 rounded-[var(--radius-full)] px-3 py-1.5 text-[13px] font-medium transition-colors",
  sidebarNavActive:
    "bg-[var(--menu-list-item-active-bg)] text-[var(--menu-list-item-active-fg)]",
  sidebarNavIdle:
    "text-[var(--menu-list-item-fg)] hover:bg-[var(--menu-list-item-hover-bg)] hover:text-[var(--menu-list-item-hover-fg)]",
  sidebarNavIcon:
    "flex size-6 shrink-0 items-center justify-center rounded-full text-xs",
  sidebarNavIconActive: "bg-primary/15 text-primary",
  sidebarNavIconIdle: "text-[var(--menu-list-item-icon)]",
  sidebarBadge:
    "ml-auto rounded-[var(--radius-full)] bg-[var(--surface-container-highest)] px-2 py-0.5 font-mono text-[10px] font-medium text-muted-foreground",
  navActive:
    "border-[var(--primary)] bg-primary/10 font-medium text-primary",
  navIdle:
    "border-transparent text-muted-foreground hover:bg-[var(--state-hover)] hover:text-foreground",
} as const;
