import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { motionEnterFromLeft } from "@/lib/motionClasses";
import { InfoIcon } from "@/components/ui/info-icon";
import { ScrollAreaFill } from "@/components/ui/scroll-area";
import { WorkflowPortChip } from "@/components/ui/workflow-port-chip";
import type { WorkflowPortRefItem, StepOutputPortItem } from "../workflowPortRefs";
import { setWorkflowInputRefDragData } from "../workflowInputRefDrag";

const sidePanelClass =
  "nodrag pointer-events-auto w-[280px] overflow-hidden rounded-lg border border-border bg-card shadow-none";

export function WorkflowStepInputsSidePanel({
  refs,
  animate = true,
}: {
  refs: WorkflowPortRefItem[];
  animate?: boolean;
}) {
  const { t } = useTranslation("workflows");
  const [inputsCollapsed, setInputsCollapsed] = useState(false);

  const grouped = useMemo(() => {
    const workflow = refs.filter((r) => r.kind === "workflow_input");
    const upstream = refs.filter((r) => r.kind === "upstream_output");
    return { workflow, upstream };
  }, [refs]);

  return (
    <div
      className={cn(
        sidePanelClass,
        "nowheel nopan flex flex-col",
        animate && motionEnterFromLeft,
      )}
    >
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border/60 p-4 pb-3">
        <div className="text-sm font-semibold text-foreground">
          {t("inputCount", { count: refs.length })}
        </div>
        <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <i className="far fa-arrows-up-down-left-right" aria-hidden />
          <span>{t("dragToConnect")}</span>
          <InfoIcon content={t("inputsHelp")} />
        </div>
      </div>
      <ScrollAreaFill className="max-h-[400px] min-h-0 flex-1">
        <div className="px-4 pb-4 pt-2">
          <button
            type="button"
            data-walkthrough="inputs-section-$inputs"
            data-collapsed={inputsCollapsed ? "true" : "false"}
            className="flex w-full items-center gap-2 py-1 text-left"
            onClick={() => setInputsCollapsed((v) => !v)}
          >
            <i className="far fa-circle-down fa-fw text-xs text-foreground" aria-hidden />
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
            <div className="ml-5 mt-2 flex flex-col gap-3">
              {grouped.workflow.length > 0 ? (
                <RefGroup title={t("workflowInputs")} items={grouped.workflow} />
              ) : null}
              {grouped.upstream.length > 0 ? (
                <RefGroup title={t("upstreamOutputs")} items={grouped.upstream} />
              ) : null}
              {refs.length === 0 ? (
                <p className="text-[11px] text-muted-foreground">{t("noInputRefs")}</p>
              ) : null}
            </div>
          ) : null}
        </div>
      </ScrollAreaFill>
    </div>
  );
}

function RefGroup({ title, items }: { title: string; items: WorkflowPortRefItem[] }) {
  return (
    <div>
      <p className="mb-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
        {title}
      </p>
      <div className="flex flex-wrap gap-1">
        {items.map((item) => (
          <WorkflowPortChip
            key={item.ref}
            label={item.label}
            icon={item.icon}
            variant="input"
            draggable
            dataRef={item.ref}
            onDragStart={(e) => setWorkflowInputRefDragData(e.nativeEvent, item.ref)}
          />
        ))}
      </div>
    </div>
  );
}

export function WorkflowStepOutputsSidePanel({
  outputs,
  animate = true,
}: {
  outputs: StepOutputPortItem[];
  animate?: boolean;
}) {
  const { t } = useTranslation("workflows");

  return (
    <div className={cn(sidePanelClass, "nowheel nopan p-4", animate && motionEnterFromLeft)}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="text-sm font-semibold text-foreground">
          {t("outputsCount", { count: outputs.length })}
        </div>
        <InfoIcon content={t("outputsHelp")} />
      </div>
      <div className="flex flex-wrap gap-2">
        {outputs.map((o) => (
          <WorkflowPortChip
            key={o.ref}
            label={o.label}
            icon={o.icon}
            variant="output"
            activation={o.activation}
            dataRef={o.ref}
          />
        ))}
        {outputs.length === 0 ? (
          <p className="text-[11px] text-muted-foreground">{t("noOutputs")}</p>
        ) : null}
      </div>

    </div>
  );
}
