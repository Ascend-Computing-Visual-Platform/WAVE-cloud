import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { readWorkflowInputRefFromDragEvent } from "../workflowInputRefDrag";
import type { WorkflowOutputFieldItem } from "../workflowOutputGraph";
import {
  formatOutputRefChipLabel,
  refIconForOutputChip,
  refToneForOutputChip,
} from "../workflowOutputRefs";

export const OUTPUT_FIELD_ORDER_MIME = "application/x-wave-workflow-output-field-index";

type WorkflowOutputField = WorkflowOutputFieldItem;

export function OutputFieldRow({
  field,
  index,
  usedSelectors,
  onUpdate,
  onRemove,
  onReorder,
}: {
  field: WorkflowOutputField;
  index: number;
  usedSelectors: Set<string>;
  onUpdate: (patch: Partial<WorkflowOutputField>) => void;
  onRemove: () => void;
  onReorder: (from: number, to: number) => void;
}) {
  const { t } = useTranslation("workflows");
  const [dragOver, setDragOver] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const selector = field.selector?.trim() ?? "";
  const tone = selector ? refToneForOutputChip(selector) : "neutral";
  const { state: reorderState, props: reorderProps } = useOutputFieldReorder(
    index,
    onReorder,
  );

  const handleDropRef = (event: React.DragEvent) => {
    event.preventDefault();
    event.stopPropagation();
    setDragOver(false);
    if ([...event.dataTransfer.types].includes(OUTPUT_FIELD_ORDER_MIME)) return;
    const ref = readWorkflowInputRefFromDragEvent(event.nativeEvent);
    if (!ref) {
      toast.error(t("invalidInputRefDrop"));
      return;
    }
    if (usedSelectors.has(ref) && ref !== selector) {
      toast.error(t("outputNode.refAlreadyUsed"));
      return;
    }
    onUpdate({ selector: ref });
  };

  return (
    <div
      className={cn(
        "output-field-row flex gap-1.5 rounded-lg transition-colors",
        reorderState.rowDragOver && "drag-over bg-muted/20",
      )}
      onDragOver={reorderProps.onDragOver}
      onDragLeave={reorderProps.onDragLeave}
      onDrop={reorderProps.onDrop}
    >
      <button
        type="button"
        className={cn(
          "nodrag nopan mt-0.5 flex h-6 w-5 shrink-0 cursor-grab items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground active:cursor-grabbing",
          reorderState.isDragging && "opacity-50",
        )}
        aria-label={t("outputNode.reorder")}
        draggable
        {...reorderProps}
      >
        <i className="far fa-grip-vertical text-[10px]" aria-hidden />
      </button>

      <div className="min-w-0 flex-1">
        <div className="mb-1 flex items-center justify-between gap-1">
          {editingName ? (
            <input
              className="nodrag h-6 min-w-0 flex-1 rounded bg-muted px-1.5 text-xs"
              defaultValue={field.name}
              onBlur={(e) => {
                const name = e.target.value.trim() || field.name;
                onUpdate({ name });
                setEditingName(false);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                if (e.key === "Escape") setEditingName(false);
              }}
            />
          ) : (
            <label className="truncate text-xs font-medium text-foreground">{field.name}</label>
          )}
          <div className="flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              className="nodrag flex h-4 w-4 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
              aria-label={t("outputNode.rename")}
              onClick={() => setEditingName(true)}
            >
              <i className="far fa-edit text-[10px]" aria-hidden />
            </button>
            <button
              type="button"
              className="nodrag flex h-4 w-4 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-destructive"
              aria-label={t("outputNode.remove")}
              onClick={onRemove}
            >
              <i className="far fa-times text-[10px]" aria-hidden />
            </button>
          </div>
        </div>

        <div
          className={cn("nodrag output-field-drop-zone", dragOver && "drop-zone-active")}
          onDragOver={(e) => {
            if ([...e.dataTransfer.types].includes(OUTPUT_FIELD_ORDER_MIME)) return;
            if (!isOutputRefDrag(e)) return;
            e.preventDefault();
            e.stopPropagation();
            e.dataTransfer.dropEffect = "copy";
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDropRef}
        >
          {selector ? (
            <div className={cn("output-bound-chip tone-" + tone)}>
              <i className={cn(refIconForOutputChip(selector), "text-[10px]")} aria-hidden />
              <span className="min-w-0 truncate">{formatOutputRefChipLabel(selector)}</span>
            </div>
          ) : (
            <span className="px-1 text-[11px] text-muted-foreground">
              {t("outputNode.dropRefHere")}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function isOutputRefDrag(event: React.DragEvent): boolean {
  const types = [...event.dataTransfer.types];
  return types.includes("application/x-wave-workflow-input-ref") ||
    types.includes("application/x-wave-workflow-output-ref") ||
    types.includes("text/plain");
}

function useOutputFieldReorder(index: number, onReorder: (from: number, to: number) => void) {
  const [rowDragOver, setRowDragOver] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  return {
    state: { isDragging, rowDragOver },
    props: {
      onDragStart: (event: React.DragEvent) => {
        event.stopPropagation();
        event.dataTransfer.setData(OUTPUT_FIELD_ORDER_MIME, String(index));
        event.dataTransfer.effectAllowed = "move";
        setIsDragging(true);
      },
      onDragEnd: () => {
        setIsDragging(false);
        setRowDragOver(false);
      },
      onDragOver: (event: React.DragEvent) => {
        const types = [...event.dataTransfer.types];
        if (!types.includes(OUTPUT_FIELD_ORDER_MIME)) return;
        event.preventDefault();
        event.stopPropagation();
        event.dataTransfer.dropEffect = "move";
        setRowDragOver(true);
      },
      onDragLeave: (event: React.DragEvent) => {
        const related = event.relatedTarget;
        if (
          related instanceof globalThis.Node &&
          event.currentTarget.contains(related)
        ) {
          return;
        }
        setRowDragOver(false);
      },
      onDrop: (event: React.DragEvent) => {
        const types = [...event.dataTransfer.types];
        if (!types.includes(OUTPUT_FIELD_ORDER_MIME)) return;
        event.preventDefault();
        event.stopPropagation();
        setRowDragOver(false);
        const from = Number.parseInt(event.dataTransfer.getData(OUTPUT_FIELD_ORDER_MIME), 10);
        if (!Number.isNaN(from)) onReorder(from, index);
      },
    },
  };
}
