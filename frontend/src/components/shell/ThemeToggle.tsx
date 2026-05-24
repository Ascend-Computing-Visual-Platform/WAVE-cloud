import { cn } from "@/lib/utils";
import { useTheme } from "@/components/useTheme";
import type { ThemePreference } from "@/lib/theme";
import { shellMenuIcon } from "./shellNavLinkClass";

const OPTIONS: { id: ThemePreference; label: string; icon: string }[] = [
  { id: "light", label: "浅色", icon: "fa-sun" },
  { id: "dark", label: "深色", icon: "fa-moon" },
  { id: "system", label: "系统", icon: "fa-desktop" },
];

/** M3 segmented appearance control (surface-container-high + active pill). */
export function ThemeToggle({ className, compact }: { className?: string; compact?: boolean }) {
  const { preference, setPreference } = useTheme();

  return (
    <div
      className={cn("flex w-full flex-col gap-2", className)}
      role="group"
      aria-label="外观模式"
    >
      {!compact ? (
        <span className="px-1 text-xs font-medium tracking-wide text-[var(--menu-list-header-fg)]">
          外观
        </span>
      ) : null}
      <div
        className={cn(
          "theme-toggle-track grid w-full min-w-0 max-w-full grid-cols-3 gap-1 rounded-[var(--menu-list-item-radius)] bg-[var(--menu-list-segment-track)] p-1",
        )}
      >
        {OPTIONS.map((opt) => {
          const active = preference === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              title={opt.label}
              aria-pressed={active}
              className={cn(
                "theme-toggle-segment flex min-w-0 items-center justify-center gap-1 rounded-[var(--menu-list-item-radius)] border-0 bg-transparent text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                active
                  ? "bg-[var(--menu-list-item-active-bg)] text-[var(--menu-list-item-active-fg)] shadow-none"
                  : "text-[var(--menu-list-item-fg)] shadow-none hover:bg-[var(--menu-list-item-hover-bg)] hover:text-[var(--menu-list-item-hover-fg)]",
                compact ? "px-1.5 py-1" : "px-1.5 py-1.5",
              )}
              onClick={() => setPreference(opt.id)}
            >
              <i
                className={cn(shellMenuIcon(opt.icon), "shrink-0 text-[0.75rem]")}
                aria-hidden
              />
              {!compact ? <span className="truncate">{opt.label}</span> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
