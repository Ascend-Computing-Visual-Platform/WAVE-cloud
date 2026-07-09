import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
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

type ModeDef = {
  id: BuilderAssistMode;
  icon: string;
  iconClass: string;
};

const MODE_DEFS: ModeDef[] = [
  { id: "manual", icon: "fa-hand", iconClass: "text-muted-foreground" },
  { id: "quick", icon: "fa-bolt", iconClass: "text-amber-600 dark:text-amber-400" },
  { id: "auto", icon: "fa-link", iconClass: "text-primary" },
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
  const { t } = useTranslation("workflows");
  const [open, setOpen] = useState(false);
  const active = MODE_DEFS.find((m) => m.id === mode) ?? MODE_DEFS[2];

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
          aria-label={t("builderAssist.title")}
        >
          <i className={cn("far text-xs", active!.icon, active!.iconClass)} aria-hidden />
          <span>{t(`builderAssist.${active!.id}.label`)}</span>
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
        className="w-80 rounded-[var(--radius-lg)] bg-[var(--surface-container-highest)] p-1.5"
      >
        <div className="px-2 py-1.5">
          <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            {t("builderAssist.title")}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {t("builderAssist.description")}
          </p>
        </div>
        <div className="mt-1 flex flex-col gap-1">
          {MODE_DEFS.map((item) => {
            const selected = item.id === mode;
            const bk = `builderAssist.${item.id}` as const;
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
                    <span className="text-sm font-semibold">{t(`${bk}.label`)}</span>
                    {selected ? (
                      <span className="rounded-full bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-primary">
                        {t("builderAssist.selected")}
                      </span>
                    ) : null}
                  </span>
                  <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">
                    {t(`${bk}.description`)}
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
