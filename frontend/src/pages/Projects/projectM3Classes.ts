/** 项目工作区 M3 表面与排版（与 visionEvents / tokens 对齐） */
export const pe = {
  outline: "border-[var(--outline-variant)]",
  card: "overflow-hidden rounded-[var(--radius-lg)] border border-[var(--outline-variant)] bg-card shadow-none",
  surfaceHigh: "bg-[var(--surface-container-high)]",
  surfaceHighest: "bg-[var(--surface-container-highest)]",
  titleLg: "text-2xl font-normal tracking-tight text-foreground",
  titleMd: "text-xl font-medium text-foreground",
  titleSm: "text-lg font-medium text-foreground",
  /** 表单字段标签（M3 Title Small） */
  fieldLabel: "text-sm font-medium text-foreground",
  label: "text-xs font-medium uppercase tracking-wide text-muted-foreground",
  body: "text-sm text-muted-foreground leading-relaxed",
  iconFrame:
    "flex size-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface-container-high)] text-primary",
  segmentedTrack:
    "flex gap-0.5 rounded-[var(--radius-full)] bg-[var(--surface-container-highest)] p-1",
  segmentedItem:
    "flex flex-1 items-center justify-center gap-1.5 rounded-[var(--radius-full)] px-4 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-[var(--state-hover)]",
  segmentedItemActive:
    "bg-card text-foreground shadow-sm ring-1 ring-[var(--outline-variant)]",
  /** M3 紧凑分段控件（工具栏 / 子 Tab） */
  m3SegmentedTrack:
    "inline-flex max-w-full gap-0.5 rounded-[var(--radius-full)] bg-[var(--surface-container-highest)] p-0.5",
  m3SegmentedItem:
    "rounded-[var(--radius-full)] px-2.5 py-1 text-xs font-medium tracking-wide text-[var(--menu-list-item-fg)] transition-[background-color,color] duration-200 hover:bg-[var(--state-hover)]",
  m3SegmentedItemActive:
    "bg-secondary text-secondary-foreground shadow-none hover:bg-secondary",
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
    "flex h-full min-h-0 w-full shrink-0 flex-col border-r md:w-[200px] lg:w-[220px] border-[var(--outline-variant)] bg-[var(--surface-container-low)]",
  sidebarHeader: "shrink-0 border-b border-[var(--outline-variant)] bg-card p-4",
  sidebarBack:
    "mb-4 inline-flex min-h-10 items-center gap-2 rounded-[var(--radius-full)] px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-[var(--state-hover)] hover:text-foreground",
  sidebarTypeChip:
    "inline-flex w-fit items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--outline-variant)] bg-transparent px-2.5 py-1 text-xs font-medium text-muted-foreground",
  sidebarCover:
    "relative flex h-24 items-center justify-center overflow-hidden rounded-[var(--radius-xl)] bg-[var(--surface-container-high)] ring-1 ring-inset ring-[var(--outline-variant)]",
  sidebarNav:
    "project-sidebar-scroll flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-2.5 md:p-3 [scrollbar-gutter:stable]",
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
