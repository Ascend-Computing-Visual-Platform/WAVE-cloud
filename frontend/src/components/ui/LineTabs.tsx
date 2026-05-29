import { cn } from "@/lib/utils";

export type LineTabItem<T extends string> = {
  readonly id: T;
  label: string;
  icon?: string;
  count?: number;
};

export function LineTabs<const T extends string>({
  tabs,
  active,
  onChange,
  variant = "underline",
  className,
}: {
  tabs: ReadonlyArray<LineTabItem<T>>;
  active: T;
  onChange: (id: T) => void;
  variant?: "underline" | "segmented" | "pill";
  className?: string;
}) {
  const isSegmented = variant === "segmented";
  const isPill = variant === "pill";

  return (
    <div
      role="tablist"
      className={cn(
        isPill
          ? "flex flex-wrap gap-1 border-b border-[var(--outline-variant)] pb-1"
          : isSegmented
            ? "flex gap-1 rounded-[var(--radius-md)] border border-[var(--outline-variant)] bg-[var(--surface-container-highest)] p-1"
            : "flex gap-0 border-b border-[var(--outline-variant)]",
        className,
      )}
    >
      {tabs.map((t) => {
        const selected = active === t.id;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={selected}
            className={cn(
              "inline-flex items-center gap-2 text-sm font-medium transition-[color,background-color] duration-200",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              isPill
                ? cn(
                    "rounded-[var(--radius-full)] px-3 py-1.5 shadow-none transition-colors",
                    selected
                      ? "bg-[var(--menu-list-item-active-bg)] text-[var(--menu-list-item-active-fg)] active:bg-[var(--menu-list-item-pressed-bg)]"
                      : "text-muted-foreground hover:bg-[var(--state-hover)] active:bg-[var(--state-pressed)] hover:text-foreground",
                  )
                : isSegmented
                  ? cn(
                      "flex flex-1 justify-center rounded-[var(--radius-sm)] px-3 py-2",
                      selected
                        ? "bg-card text-primary shadow-none"
                        : "text-muted-foreground hover:bg-[var(--state-hover)] hover:text-foreground",
                    )
                  : cn(
                      "relative px-4 py-3 focus-visible:ring-offset-2",
                      selected
                        ? "text-primary after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full after:bg-primary"
                        : "text-muted-foreground hover:bg-[var(--state-hover)] hover:text-foreground",
                    ),
            )}
            onClick={() => onChange(t.id)}
          >
            {t.icon ? <i className={cn("far text-xs", t.icon)} aria-hidden /> : null}
            {t.label}
            {isPill && t.count !== undefined ? (
              <span
                className={cn(
                  "rounded-[var(--radius-full)] px-1.5 py-0.5 font-mono text-[10px]",
                  selected
                    ? "bg-primary/20 text-primary"
                    : "bg-[var(--surface-container-highest)] text-muted-foreground",
                )}
              >
                {t.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
