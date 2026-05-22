import { cn } from "@/lib/utils";
import { useTheme } from "@/components/useTheme";
import type { ThemePreference } from "@/lib/theme";

const OPTIONS: { id: ThemePreference; label: string; icon: string }[] = [
  { id: "light", label: "浅色", icon: "fa-sun-bright" },
  { id: "dark", label: "深色", icon: "fa-moon" },
  { id: "system", label: "系统", icon: "fa-display" },
];

/** M3 segmented appearance control (surface-container-high + active pill). */
export function ThemeToggle({ className, compact }: { className?: string; compact?: boolean }) {
  const { preference, setPreference } = useTheme();

  return (
    <div
      className={cn("flex flex-col gap-2", className)}
      role="group"
      aria-label="外观模式"
    >
      {!compact ? (
        <span className="px-1 text-xs font-medium tracking-wide text-muted-foreground">
          外观
        </span>
      ) : null}
      <div className="flex rounded-full bg-muted p-1">
        {OPTIONS.map((opt) => {
          const active = preference === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              title={opt.label}
              aria-pressed={active}
              className={cn(
                "flex flex-1 items-center justify-center gap-1.5 rounded-full px-2 py-1.5 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                active
                  ? "bg-card text-foreground"
                  : "text-muted-foreground hover:bg-[var(--state-hover)] hover:text-foreground",
                compact && "px-1.5 py-1",
              )}
              onClick={() => setPreference(opt.id)}
            >
              <i className={cn("far", opt.icon, compact ? "text-[10px]" : "text-xs")} aria-hidden />
              {!compact ? <span>{opt.label}</span> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
