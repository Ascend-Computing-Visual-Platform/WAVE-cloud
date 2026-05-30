import { Handle, Position, useStore, type Node, type NodeProps } from "@xyflow/react";
import { memo, useCallback, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { motionEnterFromBottom } from "@/lib/motionClasses";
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

function WorkflowStepNodeComponent(props: NodeProps<Node<RFNodeData>>) {
  const { id, data, selected } = props;
  const { deleteWorkflowStep } = useWorkflowCanvasActions();
  const isDragging = useStore((s) => s.nodeLookup.get(id)?.dragging ?? false);
  const [expanded, setExpanded] = useState(false);
  const prevSelectedRef = useRef(selected);
  const selectedRef = useRef(selected);
  const expandedRef = useRef(expanded);

  useLayoutEffect(() => {
    selectedRef.current = selected;
  }, [selected]);

  useLayoutEffect(() => {
    expandedRef.current = expanded;
  }, [expanded]);

  useLayoutEffect(() => {
    if (prevSelectedRef.current && !selected) {
      setExpanded(false);
    }
    prevSelectedRef.current = selected;
  }, [selected]);

  const beginNodePointerGesture = useCallback((event: React.PointerEvent) => {
    if ((event.target as HTMLElement).closest(".nodrag")) return;

    const start = { x: event.clientX, y: event.clientY };
    let moved = false;

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - start.x;
      const dy = ev.clientY - start.y;
      if (dx * dx + dy * dy > 25) {
        moved = true;
      }
    };

    const onUp = () => {
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerup", onUp);
      document.removeEventListener("pointercancel", onUp);
      if (moved) return;
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          if (selectedRef.current && !expandedRef.current) {
            setExpanded(true);
          }
        });
      });
    };

    document.addEventListener("pointermove", onMove);
    document.addEventListener("pointerup", onUp);
    document.addEventListener("pointercancel", onUp);
  }, []);

  const deleteStep = useCallback(() => {
    deleteWorkflowStep(id);
  }, [deleteWorkflowStep, id]);

  const setInput = useCallback(
    (name: string, value: string) => {
      const { nodes, edges, syncFromFlow } = useWorkflowStore.getState();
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
    },
    [id],
  );

  const revealChrome = useCallback(() => {
    if (selected) {
      setExpanded(true);
    }
  }, [selected]);

  const showSelectedChrome = selected && expanded;

  const def = getStepDefinition(data.blockType, data.label);
  const colorClass = getBlockColorClass(data.blockType);
  const inputs = (data.inputs ?? {}) as Record<string, string>;
  const stepTitle = data.category ?? def.category;
  const stepKey = data.stepName ?? data.label ?? def.stepName;
  const modelId = String(inputs.model_id ?? "").trim();

  if (def.customNodeComponent) {
    const CustomNode = def.customNodeComponent;
    return <CustomNode {...props} />;
  }

  const modelMissing =
    def.fields.some((f) => f.kind === "model" && f.required) && !modelId;

  return (
    <div
      className={cn(
        "workflow-step-node stepNodeWrapper group relative w-[280px] overflow-visible",
        colorClass,
        selected && "selected",
        isDragging && "is-dragging",
      )}
      onPointerDown={beginNodePointerGesture}
    >
      <Handle type="target" position={Position.Top} className={STEP_HANDLE} />
      <div className="stepNodeAccent transition-opacity" aria-hidden />

      <div
        className={cn(
          "graphBlock relative z-10 flex flex-col gap-2.5 overflow-visible rounded-l-none border-l-0 p-3 transition-opacity",
          colorClass,
          selected && "selected",
        )}
      >
        <div
          role="button"
          tabIndex={0}
          className="flex w-full cursor-pointer items-center justify-between gap-3 active:cursor-grabbing"
          onClick={revealChrome}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") revealChrome();
          }}
        >
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <div className="graphBlockIcon">
              <i className={def.icon} aria-hidden />
            </div>
            <div className="graphBlockBody min-w-0">
              <div className="truncate text-[11px] capitalize text-muted-foreground">{stepTitle}</div>
              {modelId ? (
                <div className="truncate text-[11px] italic text-muted-foreground">{modelId}</div>
              ) : null}
              <div className="mt-0.5 truncate text-sm font-medium text-foreground">{stepKey}</div>
            </div>
          </div>
          {modelMissing ? (
            <div
              className="flex h-7 w-7 shrink-0 cursor-help items-center justify-center rounded-full bg-pink-100 dark:bg-destructive/15"
              title="缺少必填项"
            >
              <i className="far fa-exclamation-triangle text-xs text-pink-800 dark:text-destructive" aria-hidden />
            </div>
          ) : null}
        </div>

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
            <div className="border-t border-border/60 pt-3">
              <button
                type="button"
                className="flex h-8 w-full items-center justify-center gap-2 rounded-lg border border-border bg-card px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                onClick={() => notifyComingSoon("更多属性")}
              >
                <i className="far fa-chevron-left text-sm" aria-hidden />
                Show Additional Properties
              </button>
            </div>
          </div>
        ) : null}

        {showSelectedChrome ? (
          <p className="text-center text-[10px] text-muted-foreground">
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
          </p>
        ) : null}
      </div>

      <Handle
        type="source"
        position={Position.Bottom}
        className={STEP_HANDLE}
        data-walkthrough="step-source-handle"
      />

      {showSelectedChrome ? (
        <>
          <WorkflowStepToolbar
            onDelete={deleteStep}
            className={cn(
              "step-node-toolbar nodrag nopan absolute bottom-full left-1/2 z-50 mb-2 -translate-x-1/2",
              !isDragging && motionEnterFromBottom,
            )}
          />
          <div className="pointer-events-none absolute right-0 top-0 flex h-full translate-x-full flex-col justify-between gap-8 pl-3">
            <WorkflowStepInputsSidePanel animate={!isDragging} />
            <WorkflowStepOutputsSidePanel outputs={def.outputs} animate={!isDragging} />
          </div>
        </>
      ) : null}
    </div>
  );
}

export const WorkflowStepNode = memo(
  WorkflowStepNodeComponent,
  (prev, next) => prev.id === next.id && prev.selected === next.selected && prev.data === next.data,
);
