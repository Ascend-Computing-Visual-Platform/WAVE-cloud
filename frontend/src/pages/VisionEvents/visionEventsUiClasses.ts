import { m3 } from "@/lib/m3Classes";

export const ve = {
  ...m3,
  page: "flex h-full min-h-0 flex-col overflow-hidden bg-background",
  scroll: "min-h-0 flex-1",
  header: "shrink-0 bg-[var(--surface-container)]",
  narrow: "mx-auto flex w-full max-w-2xl flex-col gap-6",
  stepBadge:
    "flex size-5 flex-none items-center justify-center rounded-full bg-primary/15 text-[10px] font-semibold text-primary",
} as const;
