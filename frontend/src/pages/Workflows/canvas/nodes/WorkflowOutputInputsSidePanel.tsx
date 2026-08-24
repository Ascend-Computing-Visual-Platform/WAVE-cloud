import { useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { emptyStateClass } from "@/lib/m3Classes";
import { setWorkflowOutputRefDragData } from "../workflowInputRefDrag";
import {
  sidePanelInputChipClass,
  sidePanelSectionIconClass,
  type OutputSidePanelSection,
} from "../workflowOutputRefs";
import type { WorkflowPortRefItem } from "../workflowPortRefs";

export function WorkflowOutputInputsSidePanel({
  sections,
  usedSelectors,
  animate = true,
}: {
  sections: OutputSidePanelSection[];
  usedSelectors: Set<string>;
  animate?: boolean;
}) {
  const { t } = useTranslation("workflows");
  const totalCount = sections.reduce((n, s) => n + s.items.length, 0);

  return (
    <div
      className={cn(
        "nodrag nowheel nopan pointer-events-auto flex",
        animate &&
          "animate-in fade-in-0 slide-in-from-left-10 duration-300 ease-in-out",
      )}
    >
      <div className="workflow-output-inputs-panel flex w-[280px] max-h-[min(70vh,800px)] flex-col overflow-hidden rounded-lg border border-[var(--outline-variant)] bg-card shadow-lg dark:border-border dark:bg-card">
        <div className="flex shrink-0 items-center justify-between gap-2 px-3 py-3 pb-2.5 dark:border-border/60">
          <div className="text-sm font-semibold text-foreground dark:text-foreground">
            {t("outputNode.sidePanelTitle", { count: totalCount })}
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground dark:text-muted-foreground">
            <i className="far fa-arrows-up-down-left-right text-muted-foreground" aria-hidden />
            <span>{t("outputNode.dragOutputsToNode")}</span>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3 pt-2">
          <div className="divide-y divide-gray-100 dark:divide-border/60">
            {sections.map((section) => (
              <OutputRefSection
                key={section.id}
                section={section}
                usedSelectors={usedSelectors}
              />
            ))}
            {sections.length === 0 ? (
              <div className={emptyStateClass}>
                <p className="text-[11px] text-muted-foreground dark:text-muted-foreground">
                  {t("noInputRefs")}
                </p>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

function OutputRefSection({
  section,
  usedSelectors,
}: {
  section: OutputSidePanelSection;
  usedSelectors: Set<string>;
}) {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div className="py-2 first:pt-0 last:pb-0">
      <button
        type="button"
        data-walkthrough={`inputs-section-${section.id}`}
        data-collapsed={collapsed ? "true" : "false"}
        className="flex w-full items-center gap-2 py-1 text-left"
        onClick={() => setCollapsed((v) => !v)}
      >
        <i
          className={cn(
            section.icon,
            "fa-fw shrink-0 text-xs",
            sidePanelSectionIconClass(section.accent),
          )}
          aria-hidden
        />
        <span className="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap text-xs font-medium text-foreground dark:text-foreground">
          {section.label}
        </span>
        <i
          className={cn(
            "far fa-chevron-down fa-fw shrink-0 text-xs text-muted-foreground transition-transform dark:text-muted-foreground",
            collapsed && "-rotate-90",
          )}
          aria-hidden
        />
      </button>
      {!collapsed ? (
        <div className="mt-1.5 flex flex-wrap gap-1 pl-4">
          {section.items.map((item) => (
            <OutputSidePanelDraggableChip
              key={item.ref}
              item={item}
              used={item.ref.endsWith(".*") ? false : usedSelectors.has(item.ref)}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function OutputSidePanelDraggableChip({
  item,
  used,
}: {
  item: WorkflowPortRefItem;
  used: boolean;
}) {
  const chip = (
    <div
      className={cn(
        "inline-flex max-w-full items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium",
        sidePanelInputChipClass(item.ref),
      )}
    >
      <i className={cn(item.icon, "text-[10px]")} aria-hidden />
      <span className="min-w-0 overflow-hidden text-ellipsis whitespace-nowrap">
        {item.label}
      </span>
    </div>
  );

  if (used) {
    return (
      <div className="max-w-full cursor-not-allowed opacity-50">
        <div className="max-w-full">{chip}</div>
      </div>
    );
  }

  return (
    <div
      className="nodrag nopan max-w-full cursor-grab select-none active:cursor-grabbing"
      draggable
      data-draggable="true"
      data-output-ref={item.ref}
      data-input-ref={item.ref}
      onDragStart={(e) => setWorkflowOutputRefDragData(e.nativeEvent, item.ref)}
    >
      <div className="max-w-full">{chip}</div>
    </div>
  );
}
