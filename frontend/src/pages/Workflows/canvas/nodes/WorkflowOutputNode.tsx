import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Handle, Position, useStore, type Node, type NodeProps } from "@xyflow/react";
import { toast } from "sonner";

import { useWorkflowStore } from "@/stores/workflowStore";
import type { RFNodeData } from "@/types/workflow";
import { cn } from "@/lib/utils";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { WORKFLOW_NODE_HANDLE_CLASS } from "../workflowNodeChrome";
import {
  readWorkflowInputRefFromDragEvent,
  WORKFLOW_INPUT_REF_MIME,
  WORKFLOW_OUTPUT_REF_MIME,
} from "../workflowInputRefDrag";
import {
  hasOutputNodeUpstreamConnection,
  type WorkflowOutputFieldItem,
} from "../workflowOutputGraph";
import {
  getOutputNodeDraggableRefs,
  groupOutputNodeDraggableRefs,
  outputFieldNameFromSelector,
} from "../workflowOutputRefs";
import { useNodePointerGesture } from "../useNodePointerGesture";
import { WorkflowOutputInputsSidePanel } from "./WorkflowOutputInputsSidePanel";
import { OutputFieldRow, OUTPUT_FIELD_ORDER_MIME } from "./OutputFieldRow";
import "./workflow-output-node.css";

type WorkflowOutputField = WorkflowOutputFieldItem;

function nextOutputFieldName(outputs: WorkflowOutputField[]): string {
  let n = outputs.length + 1;
  let name = `output_${n}`;
  const taken = new Set(outputs.map((o) => o.name));
  while (taken.has(name)) {
    n += 1;
    name = `output_${n}`;
  }
  return name;
}

function isOutputRefDrag(event: React.DragEvent): boolean {
  const types = [...event.dataTransfer.types];
  return (
    types.includes(WORKFLOW_INPUT_REF_MIME) ||
    types.includes(WORKFLOW_OUTPUT_REF_MIME) ||
    types.includes("text/plain")
  );
}

export function WorkflowOutputNode({ id, selected }: NodeProps<Node<RFNodeData>>) {
  const { t } = useTranslation("workflows");
  const isDragging = useStore((s) => s.nodeLookup.get(id)?.dragging ?? false);
  const { expanded, beginNodePointerGesture } = useNodePointerGesture(selected);
  const showSidePanel = selected && expanded && !isDragging;
  // Use scalar selectors to avoid re-renders on position-only changes.
  const nodeCount = useWorkflowStore((s) => s.nodes.length);
  const edgeCount = useWorkflowStore((s) => s.edges.length);
  void edgeCount;
  const workflow = useWorkflowStore((s) => s.workflow);
  const patchWorkflowOutputs = useWorkflowStore((s) => s.patchWorkflowOutputs);

  const outputs = useMemo(() => workflow.outputs ?? [], [workflow.outputs]);
  const edgeEdges = useWorkflowStore.getState().edges;
  const connected = hasOutputNodeUpstreamConnection(edgeEdges);

  const patchOutputs = useCallback(
    (next: WorkflowOutputField[]) => {
      patchWorkflowOutputs(next);
    },
    [patchWorkflowOutputs],
  );

  const draggableRefs = useMemo(
    () => {
      const { nodes, workflow: wf } = useWorkflowStore.getState();
      return getOutputNodeDraggableRefs(nodes, wf);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [workflow, nodeCount],
  );

  const sidePanelSections = useMemo(
    () => {
      const { nodes } = useWorkflowStore.getState();
      return groupOutputNodeDraggableRefs(draggableRefs, nodes);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [draggableRefs, nodeCount],
  );

  const usedSelectors = useMemo(() => {
    const set = new Set<string>();
    for (const o of outputs) {
      if (o.selector?.trim()) set.add(o.selector.trim());
    }
    return set;
  }, [outputs]);

  const addOutputFromRef = useCallback(
    (ref: string) => {
      if (!ref.endsWith(".*") && usedSelectors.has(ref)) {
        toast.error(t("outputNode.refAlreadyUsed"));
        return false;
      }
      const { nodes } = useWorkflowStore.getState();
      const name = outputFieldNameFromSelector(ref, nodes);
      const taken = new Set(outputs.map((o) => o.name));
      const finalName = taken.has(name) ? nextOutputFieldName(outputs) : name;
      patchOutputs([
        ...outputs,
        { type: "JsonField", name: finalName, selector: ref },
      ]);
      toast.success(t("outputNode.addedFromPanel", { name: finalName }));
      return true;
    },
    [outputs, patchOutputs, t, usedSelectors],
  );

  const handleAddOutput = () => {
    const name = nextOutputFieldName(outputs);
    patchOutputs([...outputs, { type: "JsonField", name }]);
    toast.success(t("outputNode.addedField", { name }));
  };

  const handleReorder = (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex) return;
    const next = [...outputs];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved!);
    patchOutputs(next);
  };

  const [outputsDropActive, setOutputsDropActive] = useState(false);

  const consumeRefDrop = useCallback(
    (event: React.DragEvent): boolean => {
      event.preventDefault();
      event.stopPropagation();
      setOutputsDropActive(false);
      if ([...event.dataTransfer.types].includes(OUTPUT_FIELD_ORDER_MIME)) {
        return false;
      }
      const ref = readWorkflowInputRefFromDragEvent(event.nativeEvent);
      if (!ref) {
        toast.error(t("invalidInputRefDrop"));
        return false;
      }
      return addOutputFromRef(ref);
    },
    [addOutputFromRef, t],
  );

  const handleOutputsPanelDragOver = (event: React.DragEvent) => {
    if ([...event.dataTransfer.types].includes(OUTPUT_FIELD_ORDER_MIME)) {
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      return;
    }
    if (isOutputRefDrag(event)) {
      event.preventDefault();
      event.stopPropagation();
      event.dataTransfer.dropEffect = "copy";
      setOutputsDropActive(true);
    }
  };

  return (
    <div
      className={cn(
        "workflow-output-node group relative w-[280px] overflow-visible rounded-lg border-2 border-border bg-card",
        "bg-gradient-to-b from-muted/30 to-card shadow-sm transition-shadow hover:shadow-md",
      )}
      onPointerDown={beginNodePointerGesture}
    >
      <div className="flex items-start justify-between p-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-md bg-muted dark:bg-muted">
            <i
              className="far fa-circle-up text-lg text-muted-foreground dark:text-muted-foreground"
              aria-hidden
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium text-foreground">
              {t("outputNode.title")}
            </div>
            <div className="text-[10px] text-muted-foreground">
              {t("outputNode.subtitle")}
            </div>
          </div>
        </div>
        <TooltipProvider delayDuration={200}>
          <Tooltip>
            <TooltipTrigger asChild>
              <div className="flex h-5 w-5 cursor-help items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
                <i className="far fa-question-circle text-xs" aria-hidden />
              </div>
            </TooltipTrigger>
            <TooltipContent side="top" sideOffset={6}>
              {t("tips.outputNodeHelp")}
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </div>

      <div
        className={cn(
          "nodrag nowheel nopan space-y-2 p-3 transition-colors",
          outputsDropActive && "bg-primary/5 ring-2 ring-inset ring-primary/25",
        )}
        onDragOver={handleOutputsPanelDragOver}
        onDragLeave={(e) => {
          const related = e.relatedTarget;
          if (related instanceof globalThis.Node && e.currentTarget.contains(related)) {
            return;
          }
          setOutputsDropActive(false);
        }}
        onDrop={consumeRefDrop}
      >
        {connected && outputs.length === 0 ? (
          <p className="text-[11px] text-muted-foreground">{t("outputNode.dropOnOutputs")}</p>
        ) : null}

        {!connected && outputs.length === 0 ? (
          <div className="rounded-lg bg-muted/30 p-4 text-center">
            <i className="far fa-link-slash mb-2 text-lg text-muted-foreground" />
            <div className="mb-1 text-xs font-medium text-foreground">
              {t("outputNode.notConnectedTitle")}
            </div>
            <div className="text-[11px] text-muted-foreground">
              {t("outputNode.notConnectedHint")}
            </div>
          </div>
        ) : null}

        {outputs.map((field, index) => (
          <OutputFieldRow
            key={`${field.name}-${field.selector ?? index}`}
            field={field}
            index={index}
            onUpdate={(patch) => {
              patchOutputs(outputs.map((o, i) => (i === index ? { ...o, ...patch } : o)));
            }}
            onRemove={() => patchOutputs(outputs.filter((_, i) => i !== index))}
            onReorder={handleReorder}
            usedSelectors={usedSelectors}
          />
        ))}

        <div
          className={cn(
            "output-field-drop-zone nodrag flex min-h-[2.75rem] items-center justify-center rounded-lg border-2 border-dashed border-border/80 px-2 text-center",
            outputsDropActive && "drop-zone-active border-primary/50",
          )}
          onDragOver={(e) => {
            if (!isOutputRefDrag(e)) return;
            e.preventDefault();
            e.stopPropagation();
            e.dataTransfer.dropEffect = "copy";
            setOutputsDropActive(true);
          }}
          onDrop={consumeRefDrop}
        >
          <span className="text-[11px] text-muted-foreground">
            {t("outputNode.dropOnOutputs")}
          </span>
        </div>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            className="nodrag flex h-[38px] min-h-[38px] w-full items-center justify-center rounded-lg border border-border bg-card px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted/50"
            data-walkthrough="add-output-button"
            onClick={handleAddOutput}
          >
            <i className="far fa-plus mr-1" aria-hidden />
            {t("outputNode.addOutput")}
          </button>
        </div>
      </div>

      <Handle
        type="target"
        position={Position.Top}
        className={WORKFLOW_NODE_HANDLE_CLASS}
        data-nodeid="$outputs"
        data-walkthrough="output-target-handle"
      />

      {showSidePanel ? (
        <div className="absolute right-0 top-0 z-10 translate-x-full pl-8">
          <WorkflowOutputInputsSidePanel
            sections={sidePanelSections}
            usedSelectors={usedSelectors}
            animate={!isDragging}
          />
        </div>
      ) : null}
    </div>
  );
}
