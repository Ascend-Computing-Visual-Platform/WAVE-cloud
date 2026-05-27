import { useTranslation } from "react-i18next";
import { notifyComingSoon } from "@/lib/uiFeedback";

export function WorkflowStepInputsSidePanel() {
  const { t } = useTranslation("workflows");

  return (
    <div className="nodrag nowheel nopan flex animate-in fade-in-0 slide-in-from-left-10 duration-300">
      <div className="flex w-[280px] flex-col overflow-hidden rounded-lg border border-border bg-card">
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border p-4 pb-3">
          <div className="text-sm font-semibold text-foreground">{t("inputCount", { count: 1 })}</div>
          <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <i className="far fa-arrows-up-down-left-right text-muted-foreground" aria-hidden />
            <span>{t("dragToConnect")}</span>
          </div>
        </div>
        <div className="scrollbar-hidden max-h-[400px] min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-2">
          <div className="divide-y divide-border">
            <div className="py-2 first:pt-0 last:pb-0">
              <button type="button" className="flex w-full items-center gap-2 py-1 text-left">
                <i className="far fa-arrow-down-to-line fa-fw text-xs text-foreground" aria-hidden />
                <span className="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap text-xs font-medium text-foreground">
                  inputs
                </span>
                <i className="far fa-chevron-down fa-fw text-xs text-muted-foreground" aria-hidden />
              </button>
              <div className="ml-5 mt-1 flex flex-wrap gap-1">
                <div className="field-chip max-w-full cursor-grab active:cursor-grabbing">
                  <i className="far fa-image" aria-hidden />
                  <span className="min-w-0 overflow-hidden text-ellipsis whitespace-nowrap">
                    image
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function WorkflowStepOutputsSidePanel({
  outputs,
}: {
  outputs: { name: string; label: string; icon: string }[];
}) {
  const { t } = useTranslation("workflows");

  return (
    <div className="nodrag flex animate-in fade-in-0 slide-in-from-left-10 duration-300">
      <div className="w-[280px] rounded-lg border border-border bg-card p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="text-sm font-semibold text-foreground">
            {t("outputsCount", { count: outputs.length })}
          </div>
          <button
            type="button"
            className="flex h-5 w-5 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            aria-label={t("outputsHelp")}
            onClick={() => notifyComingSoon(t("outputsHelp"))}
          >
            <i className="far fa-question-circle text-xs" aria-hidden />
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {outputs.map((o) => (
            <span key={o.name} className="output-chip cursor-not-allowed">
              <i className={o.icon} aria-hidden />
              <span className="min-w-0 overflow-hidden text-ellipsis whitespace-nowrap">
                {o.label}
              </span>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
