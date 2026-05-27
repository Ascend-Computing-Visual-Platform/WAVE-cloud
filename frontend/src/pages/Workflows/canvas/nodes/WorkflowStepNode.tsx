import { Handle, Position, useStore, type Node, type NodeProps } from "@xyflow/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { notifyComingSoon } from "@/lib/uiFeedback";
import { useWorkflowStore } from "@/stores/workflowStore";
import type { RFNodeData } from "@/types/workflow";
import { useWorkflowCanvasActions } from "../useWorkflowCanvasActions";
import { getBlockColorClass } from "../workflowBlockCatalog";
import { getStepDefinition } from "../workflowStepSchemas";
import { WorkflowStepFieldRow } from "./WorkflowStepFieldRow";
import { WorkflowStepToolbar } from "./WorkflowStepToolbar";
import { WorkflowStepInputsSidePanel, WorkflowStepOutputsSidePanel } from "./WorkflowStepSidePanels";
import "./workflow-step-node.css";

const STEP_HANDLE =
  "react-flow__handle nodrag nopan !h-5 !w-5 !border !border-border !bg-card";

export function WorkflowStepNode({ id, data, selected }: NodeProps<Node<RFNodeData>>) {
  const nodes = useWorkflowStore((s) => s.nodes);
  const edges = useWorkflowStore((s) => s.edges);
  const syncFromFlow = useWorkflowStore((s) => s.syncFromFlow);
  const { deleteWorkflowStep } = useWorkflowCanvasActions();
  const isDragging = useStore((s) => s.nodeLookup.get(id)?.dragging ?? false);
  const [chromeSuppressedAfterDrag, setChromeSuppressedAfterDrag] = useState(false);
  const prevDraggingRef = useRef(isDragging);
  const prevSelectedRef = useRef(selected);

  useLayoutEffect(() => {
    if (prevDraggingRef.current && !isDragging) {
      setChromeSuppressedAfterDrag(true);
    }
    prevDraggingRef.current = isDragging;
  }, [isDragging]);

  useEffect(() => {
    if (!prevSelectedRef.current && selected) {
      setChromeSuppressedAfterDrag(false);
    }
    prevSelectedRef.current = selected;
  }, [selected]);

  const showSelectedChrome = selected && !isDragging && !chromeSuppressedAfterDrag;

  const def = getStepDefinition(data.blockType, data.label);
  const colorClass = getBlockColorClass(data.blockType);
  const inputs = (data.inputs ?? {}) as Record<string, string>;
  const stepTitle = data.category ?? def.category;
  const stepKey = data.stepName ?? data.label ?? def.stepName;
  const modelId = String(inputs.model_id ?? "").trim();

  const deleteStep = () => {
    deleteWorkflowStep(id);
  };

  const setInput = (name: string, value: string) => {
    const node = nodes.find((n) => n.id === id);
    if (!node) return;
    const nextNodes = nodes.map((n) =>
      n.id === id
        ? {
            ...n,
            data: {
              ...n.data,
              inputs: { ...(n.data.inputs as Record<string, unknown>), [name]: value },
            },
          }
        : n,
    );
    syncFromFlow(nextNodes, edges);
  };

  const modelMissing =
    def.fields.some((f) => f.kind === "model" && f.required) && !modelId;

  return (
    <div
      className={cn(
        "workflow-step-node stepNodeWrapper group relative flex w-[280px] overflow-visible",
        colorClass,
        selected && "selected",
      )}
      style={{ width: 280 }}
    >
      <Handle type="target" position={Position.Top} className={STEP_HANDLE} />
      <div className="stepNodeAccent transition-opacity" aria-hidden />

      <div
        className={cn(
          "graphBlock relative z-10 flex w-full flex-col overflow-visible transition-opacity",
          colorClass,
          selected && "selected",
        )}
      >
        <div className="relative z-10 flex w-full flex-col gap-2.5">
          <button
            type="button"
            className="flex w-full cursor-pointer items-center justify-between gap-3 border-0 bg-transparent p-0 text-left active:cursor-grabbing"
            onClick={() => {
              if (selected && chromeSuppressedAfterDrag) {
                setChromeSuppressedAfterDrag(false);
              }
            }}
          >
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <div className="graphBlockIcon">
                <i className={def.icon} aria-hidden />
              </div>
              <div className="graphBlockBody min-w-0">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1 text-[11px] capitalize text-muted-foreground">
                    <span className="truncate">{stepTitle}</span>
                  </div>
                  {modelId ? (
                    <div className="truncate text-[11px] italic text-muted-foreground">{modelId}</div>
                  ) : null}
                  <div className="mt-0.5 truncate text-sm font-medium text-foreground">{stepKey}</div>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1">
              {modelMissing ? (
                <div
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-destructive/15"
                  title="缺少必填项"
                >
                  <i className="far fa-exclamation-triangle text-xs text-destructive" aria-hidden />
                </div>
              ) : null}
            </div>
          </button>

          {showSelectedChrome && def.fields.length > 0 ? (
            <div className="workflow-form-fields flex flex-col gap-2.5">
              {def.fields.map((field) => (
                <WorkflowStepFieldRow
                  key={field.name}
                  field={field}
                  value={inputs[field.name] ?? ""}
                  onChange={(v) => setInput(field.name, v)}
                  onClear={() => setInput(field.name, "")}
                />
              ))}
              <div className="border-t border-border pt-3">
                <button
                  type="button"
                  className="flex h-8 min-h-8 w-full items-center justify-center gap-2 rounded-lg border border-border bg-card px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                  onClick={() => notifyComingSoon("更多属性")}
                >
                  <i className="far fa-chevron-left text-sm" aria-hidden />
                  Show Additional Properties
                </button>
              </div>
            </div>
          ) : null}

          {showSelectedChrome ? (
            <div className="flex flex-col items-center gap-0.5 text-[10px] text-muted-foreground">
              <div>
                Powered by{" "}
                <a
                  href="https://github.com/roboflow/inference"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary hover:underline"
                >
                  Inference
                </a>
                <i className="fab fa-github ml-0.5 text-foreground" aria-hidden />
              </div>
            </div>
          ) : null}
        </div>
      </div>

      <Handle
        type="source"
        position={Position.Bottom}
        className={STEP_HANDLE}
        data-walkthrough="step-source-handle"
      />

      {showSelectedChrome ? (
        <>
          <WorkflowStepToolbar onDelete={deleteStep} />
          <div className="pointer-events-none absolute right-0 top-0 flex h-full translate-x-full flex-col justify-between pl-3">
            <div className="pointer-events-auto">
              <WorkflowStepInputsSidePanel />
            </div>
            <div className="min-h-8 flex-grow" />
            <div className="pointer-events-auto">
              <WorkflowStepOutputsSidePanel outputs={def.outputs} />
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
