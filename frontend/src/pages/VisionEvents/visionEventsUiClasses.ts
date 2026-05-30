import { m3 } from "@/lib/m3SurfaceClasses";

/** 视觉事件模块 M3 表面与排版（布局类 + 共享 `m3`） */
export const ve = {
  ...m3,
  page: "flex h-full min-h-0 flex-col overflow-hidden bg-background",
  scroll: "min-h-0 flex-1 overflow-y-auto",
  inner: "px-4 pb-8 pt-4 md:px-10 md:pt-6",
  column: "mx-auto flex w-full max-w-6xl flex-col gap-6",
  narrow: "mx-auto flex w-full max-w-2xl flex-col gap-6",
  header: "shrink-0 border-b border-[var(--outline-variant)] bg-card",
  stepBadge:
    "flex size-5 flex-none items-center justify-center rounded-full bg-primary/15 text-[10px] font-semibold text-primary",
} as const;
