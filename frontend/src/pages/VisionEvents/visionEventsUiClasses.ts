/** 视觉事件模块 M3 表面与排版（对齐 tokens.css / docs/ui.md） */
export const ve = {
  page: "flex h-full min-h-0 flex-col overflow-hidden bg-background",
  scroll: "min-h-0 flex-1 overflow-y-auto",
  inner: "px-4 pb-8 pt-4 md:px-10 md:pt-6",
  column: "mx-auto flex w-full max-w-6xl flex-col gap-6",
  narrow: "mx-auto flex w-full max-w-2xl flex-col gap-6",
  outline: "border-[var(--outline-variant)]",
  card: "overflow-hidden rounded-[var(--radius-lg)] border border-[var(--outline-variant)] bg-card shadow-none",
  panel: "rounded-[var(--radius-lg)] border border-[var(--outline-variant)] bg-[var(--surface-container-high)] shadow-none",
  header: "shrink-0 border-b border-[var(--outline-variant)] bg-card",
  titleLg: "text-2xl font-normal tracking-tight text-foreground",
  titleMd: "text-xl font-medium text-foreground",
  titleSm: "text-lg font-medium text-foreground",
  label: "text-xs font-medium uppercase tracking-wide text-muted-foreground",
  body: "text-sm text-muted-foreground leading-relaxed",
  bodyEmphasis: "text-sm text-foreground leading-relaxed",
  link: "font-medium text-primary underline-offset-4 transition-colors hover:text-primary/90 hover:underline",
  stepBadge:
    "flex size-5 flex-none items-center justify-center rounded-full bg-primary/15 text-[10px] font-semibold text-primary",
} as const;
