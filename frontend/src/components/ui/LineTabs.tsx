import { cn } from "@/lib/utils";

export type LineTabItem<T extends string> = {
  readonly id: T;
  label: string;
  icon: string;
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
  variant?: "underline" | "segmented";
  className?: string;
}) {
  const isSegmented = variant === "segmented";

  return (
    <div
      role="tablist"
      className={cn(
        isSegmented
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
              "flex items-center gap-2 text-sm font-medium transition-[color,background-color] duration-200",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              isSegmented
                ? cn(
                    "flex-1 justify-center rounded-[var(--radius-sm)] px-3 py-2",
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
            <i className={cn("far text-xs", t.icon)} aria-hidden />
            {t.label}
          </button>
        );
      })}
    </div>
  );
}
