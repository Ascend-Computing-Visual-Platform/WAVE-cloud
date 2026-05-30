import { useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { motionEnterFromLeft } from "@/lib/motionClasses";
import { notifyComingSoon } from "@/lib/uiFeedback";
import { WORKFLOW_NODE_HELP_BTN } from "../workflowNodeChrome";
import { setWorkflowInputRefDragData } from "../workflowInputRefDrag";

const INPUT_REFS = [
  { ref: "$inputs.image", label: "image", icon: "far fa-image" },
] as const;

const sidePanelClass =
  "nodrag pointer-events-auto w-[280px] overflow-hidden rounded-lg border border-border bg-card shadow-none";

export function WorkflowStepInputsSidePanel({ animate = true }: { animate?: boolean }) {
  const { t } = useTranslation("workflows");
  const [inputsCollapsed, setInputsCollapsed] = useState(false);

  return (
    <div
      className={cn(
        sidePanelClass,
        "nowheel nopan flex flex-col",
        animate && motionEnterFromLeft,
      )}
    >
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border/60 p-4 pb-3">
        <div className="text-sm font-semibold text-foreground">{t("inputCount", { count: 1 })}</div>
        <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <i className="far fa-arrows-up-down-left-right" aria-hidden />
          <span>{t("dragToConnect")}</span>
        </div>
      </div>
      <div className="max-h-[400px] min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-2">
        <button
          type="button"
          data-walkthrough="inputs-section-$inputs"
          data-collapsed={inputsCollapsed ? "true" : "false"}
          className="flex w-full items-center gap-2 py-1 text-left"
          onClick={() => setInputsCollapsed((v) => !v)}
        >
          <i className="far fa-arrow-down-to-line fa-fw text-xs text-foreground" aria-hidden />
          <span className="min-w-0 flex-1 truncate text-xs font-medium text-foreground">inputs</span>
          <i
            className={cn(
              "far fa-chevron-down fa-fw text-xs text-muted-foreground transition-transform",
              inputsCollapsed && "-rotate-90",
            )}
            aria-hidden
          />
        </button>
        {!inputsCollapsed ? (
          <div className="ml-5 mt-1 flex flex-wrap gap-1">
            {INPUT_REFS.map((item) => (
              <div
                key={item.ref}
                draggable
                data-input-ref={item.ref}
                className="input-ref-chip max-w-full cursor-grab active:cursor-grabbing"
                onDragStart={(event) => setWorkflowInputRefDragData(event.nativeEvent, item.ref)}
              >
                <i className={cn(item.icon, "text-[10px]")} aria-hidden />
                <span className="min-w-0 truncate">{item.label}</span>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function WorkflowStepOutputsSidePanel({
  outputs,
  animate = true,
}: {
  outputs: { name: string; label: string; icon: string }[];
  animate?: boolean;
}) {
  const { t } = useTranslation("workflows");

  return (
    <div className={cn(sidePanelClass, "p-4", animate && motionEnterFromLeft)}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="text-sm font-semibold text-foreground">
          {t("outputsCount", { count: outputs.length })}
        </div>
        <button
          type="button"
          className={WORKFLOW_NODE_HELP_BTN}
          aria-label={t("outputsHelp")}
          onClick={() => notifyComingSoon(t("outputsHelp"))}
        >
          <i className="far fa-question-circle text-xs" aria-hidden />
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        {outputs.map((o) => (
          <div key={o.name} className="output-chip cursor-not-allowed">
            <i className={o.icon} aria-hidden />
            <span className="min-w-0 truncate">{o.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
