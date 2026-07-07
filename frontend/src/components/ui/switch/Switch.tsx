import { cn } from "@/lib/utils";

interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  className?: string;
}

export function Switch({ checked, onChange, label, className }: SwitchProps) {
  return (
    <label className={cn("flex cursor-pointer items-center gap-2", className)}>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative inline-flex h-6 w-10 shrink-0 items-center rounded-full transition-colors duration-200 ease-in-out",
          "focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-1 focus-visible:ring-offset-background",
          checked
            ? "bg-primary"
            : "bg-[var(--outline-variant)]",
        )}
      >
        <span
          className={cn(
            "pointer-events-none inline-block size-4 rounded-full shadow-sm transition-all duration-200 ease-in-out",
            checked
              ? "translate-x-[22px] bg-white"
              : "translate-x-0.5 bg-white",
          )}
        />
      </button>
      {label && (
        <span className="text-xs text-muted-foreground">{label}</span>
      )}
    </label>
  );
}
