import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

import {
  saveBuilderAssistMode,
  type BuilderAssistMode,
} from "./builderAssist";

export type { BuilderAssistMode } from "./builderAssist";

const MODES: {
  id: BuilderAssistMode;
  label: string;
  description: string;
  icon: string;
  iconClass: string;
}[] = [
  {
    id: "manual",
    label: "Manual",
    description: "Manual builder. No suggestions and no automatic field wiring.",
    icon: "fa-hand",
    iconClass: "text-muted-foreground",
  },
  {
    id: "quick",
    label: "Quick",
    description: "Show suggestions, but only apply them when you accept them.",
    icon: "fa-bolt",
    iconClass: "text-amber-600 dark:text-amber-400",
  },
  {
    id: "auto",
    label: "Auto",
    description:
      "Automatically wire compatible fields when blocks are connected or inserted.",
    icon: "fa-link",
    iconClass: "text-primary",
  },
];

export function BuilderAssistMenu({
  mode,
  onModeChange,
  disabled,
}: {
  mode: BuilderAssistMode;
  onModeChange: (mode: BuilderAssistMode) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const active = MODES.find((m) => m.id === mode) ?? MODES[2]!;

  useEffect(() => {
    saveBuilderAssistMode(mode);
  }, [mode]);

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="tonal"
          size="xs"
          disabled={disabled}
          className="h-8 gap-1.5 rounded-full px-3 text-xs font-medium"
          aria-label="Builder Assist 模式"
        >
          <i className={cn("far text-xs", active.icon, active.iconClass)} aria-hidden />
          <span>{active.label}</span>
          <i
            className={cn(
              "far fa-chevron-down text-[10px] transition-transform",
              open && "rotate-180",
            )}
            aria-hidden
          />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        sideOffset={8}
        className="w-80 rounded-[var(--radius-lg)] p-1.5 shadow-none"
      >
        <div className="px-2 py-1.5">
          <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Builder Assist
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Choose how much help the builder gives while you connect and insert blocks.
          </p>
        </div>
        <div className="mt-1 flex flex-col gap-1">
          {MODES.map((item) => {
            const selected = item.id === mode;
            return (
              <button
                key={item.id}
                type="button"
                className={cn(
                  "flex w-full items-start gap-3 rounded-[var(--radius-md)] px-3 py-2.5 text-left transition-colors",
                  selected
                    ? "bg-secondary text-foreground"
                    : "text-foreground hover:bg-[var(--state-hover)]",
                )}
                onClick={() => {
                  onModeChange(item.id);
                  setOpen(false);
                }}
              >
                <span
                  className={cn(
                    "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-card ring-1",
                    selected ? "ring-primary/40" : "ring-border",
                  )}
                >
                  <i className={cn("far text-xs", item.icon, item.iconClass)} aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold">{item.label}</span>
                    {selected ? (
                      <span className="rounded-full bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-primary">
                        Selected
                      </span>
                    ) : null}
                  </span>
                  <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">
                    {item.description}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
