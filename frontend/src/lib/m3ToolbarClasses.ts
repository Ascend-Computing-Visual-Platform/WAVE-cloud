/** 工具栏控件壳层样式（输入框等；按钮见 m3-button-variants） */
export const m3ToolbarInputClassName = [
  "h-9 min-w-0 rounded-[var(--radius-sm)] border border-[var(--outline-variant)] bg-background px-3 text-sm shadow-none transition-colors outline-none",
  "placeholder:text-muted-foreground",
  "focus-visible:border-2 focus-visible:border-primary",
  "disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-38",
].join(" ");
