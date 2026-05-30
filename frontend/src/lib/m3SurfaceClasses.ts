/** 跨模块 M3 表面与排版（对齐 tokens.css / docs/ui.md） */
export const m3 = {
  outline: "border-[var(--outline-variant)]",
  card: "overflow-hidden rounded-[var(--radius-lg)] border border-[var(--outline-variant)] bg-card shadow-none",
  panel:
    "rounded-[var(--radius-lg)] border border-[var(--outline-variant)] bg-[var(--surface-container-high)] shadow-none",
  surfaceHigh: "bg-[var(--surface-container-high)]",
  surfaceHighest: "bg-[var(--surface-container-highest)]",
  titleLg: "text-2xl font-normal tracking-tight text-foreground",
  titleMd: "text-xl font-medium text-foreground",
  titleSm: "text-lg font-medium text-foreground",
  /** 表单字段标签（M3 Title Small） */
  fieldLabel: "text-sm font-medium text-foreground",
  label: "text-xs font-medium uppercase tracking-wide text-muted-foreground",
  body: "text-sm text-muted-foreground leading-relaxed",
  bodyEmphasis: "text-sm text-foreground leading-relaxed",
  link: "font-medium text-primary underline-offset-4 transition-colors hover:text-primary/90 hover:underline",
} as const;
