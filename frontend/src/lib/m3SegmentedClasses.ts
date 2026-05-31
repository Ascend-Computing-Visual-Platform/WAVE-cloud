import { cn } from "@/lib/utils";

/** M3 紧凑分段控件轨道 */
export const m3SegmentedTrackClassName = cn(
  "inline-flex max-w-full gap-0.5 rounded-[var(--radius-full)] bg-[var(--surface-container-highest)] p-0.5",
);

/** M3 分段项默认态 */
export const m3SegmentedItemClassName = cn(
  "rounded-[var(--radius-full)] px-2.5 py-1 text-xs font-medium tracking-wide text-[var(--menu-list-item-fg)] transition-[background-color,color] duration-200 hover:bg-[var(--state-hover)]",
);

/** M3 分段项选中态 */
export const m3SegmentedItemActiveClassName = cn(
  "bg-secondary text-secondary-foreground shadow-none hover:bg-secondary",
);
