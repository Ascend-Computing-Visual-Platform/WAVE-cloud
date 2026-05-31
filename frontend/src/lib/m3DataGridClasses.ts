/** M3 表面上的 DataGrid 样式（对齐 docs/ui.md，无 elevation） */
export const m3Grid = {
  root: "flex w-full flex-col overflow-hidden rounded-[var(--radius-lg)] border border-[var(--outline-variant)] bg-card shadow-none",
  main: "relative w-full min-h-0 flex-1 overflow-auto",
  columnHeaders:
    "sticky top-0 z-10 border-b border-[var(--outline-variant)] bg-[var(--surface-container-high)]",
  columnHeader:
    "px-3 py-2.5 text-left text-[11px] font-medium tracking-wide text-foreground",
  columnHeaderAlignCenter: "text-center",
  columnHeaderAlignRight: "text-right",
  row: "border-b border-[var(--outline-variant)] transition-colors last:border-b-0",
  rowInteractive: "cursor-pointer hover:bg-[var(--state-hover)]",
  rowSelected: "bg-[var(--menu-list-item-active-bg)]",
  cell: "px-3 py-2.5 align-middle text-sm text-foreground",
  cellAlignCenter: "text-center",
  cellAlignRight: "text-right",
  footer:
    "flex flex-wrap items-center justify-between gap-3 border-t border-[var(--outline-variant)] bg-card px-3 py-2 text-sm text-muted-foreground",
  overlay: "absolute inset-0 z-20 flex items-center justify-center bg-card/80",
  empty: "px-4 py-12 text-center text-sm text-muted-foreground",
} as const;
