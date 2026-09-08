import { Handle, Position, useStore, type Node, type NodeProps } from "@xyflow/react";
import { memo, useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { motionEnterFromBottom } from "@/lib/motionClasses";
import { buildFullStepJsonString } from "@/lib/workflowStepJson";
import { getWorkflowBlockSourceMeta } from "../workflowBlockSource";
import { WorkflowPortChip } from "@/components/ui/workflow-port-chip";
import { useWorkflowStore, getWorkflowSnapshot } from "@/stores/workflowStore";
import { runWorkflowStep } from "@/api/workflows";
import type { RFNodeData } from "@/types/workflow";
import { workflowRegistry } from "../../registry";
import { useWorkflowStepTest } from "../../run/useWorkflowStepTest";
import { useWorkflowCanvasActions } from "../useWorkflowCanvasActions";
import { getBlockColorClass } from "../workflowBlockCatalog";
import {
  getDraggableInputRefs,
  getStepOutputPortRefs,
} from "../workflowPortRefs";
import { getStepDefinition } from "../workflowStepSchemas";
import { useNodePointerGesture } from "../useNodePointerGesture";
import { WorkflowStepFieldRow } from "./WorkflowStepFieldRow";
import { WorkflowStepToolbar } from "./WorkflowStepToolbar";
import { WorkflowStepInputsSidePanel, WorkflowStepOutputsSidePanel } from "./WorkflowStepSidePanels";
import { TrainingPipelineNode } from "./TrainingPipelineNode";
import "./workflow-step-node.css";

const STEP_HANDLE =
  "react-flow__handle nodrag nopan !h-5 !w-5 !border !border-border !bg-card";

/** Thin wrapper: dispatches training-architecture blocks to the dedicated node. */
function WorkflowStepNodeSwitcher(props: NodeProps<Node<RFNodeData>>) {
  const { data } = props;
  if (data.blockType === "wave/training_pipeline@v1") {
    return <TrainingPipelineNode {...props} />;
  }
  return <WorkflowStepNodeInner {...props} />;
}

function WorkflowStepNodeInner(props: NodeProps<Node<RFNodeData>>) {
  const { id, data, selected } = props;
  const { t } = useTranslation("workflows");
  const { deleteWorkflowStep, openJsonInspector } = useWorkflowCanvasActions();
  // Use scalar selectors to avoid re-renders on position-only changes.
  // Port refs are computed from getState() inside useMemo — no need to subscribe
  // to the full arrays which change on every node drag.
  const nodeCount = useWorkflowStore((s) => s.nodes.length);
  const edgeCount = useWorkflowStore((s) => s.edges.length);
  const workflowSpec = useWorkflowStore((s) => s.workflow);
  const isDragging = useStore((s) => s.nodeLookup.get(id)?.dragging ?? false);
  const { expanded, setExpanded, beginNodePointerGesture } = useNodePointerGesture(selected, {
    onDeselect: () => setShowAdvanced(false),
  });
  const [showAdvanced, setShowAdvanced] = useState(false);
  const { running: testRunning, runStepTest } = useWorkflowStepTest(id);

  const deleteStep = useCallback(() => {
    deleteWorkflowStep(id);
  }, [deleteWorkflowStep, id]);

  const setInput = useCallback(
    (name: string, value: string) => {
      const { nodes: currentNodes, edges: currentEdges, syncFromFlow } = useWorkflowStore.getState();
      const node = currentNodes.find((n) => n.id === id);
      if (!node) return;
      const nextNodes = currentNodes.map((n) =>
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
      syncFromFlow(nextNodes, currentEdges);
    },
    [id],
  );

  const revealChrome = useCallback(() => {
    if (selected) {
      setExpanded(true);
    }
  }, [selected, setExpanded]);

  const showSelectedChrome = selected && expanded;

  const def = getStepDefinition(data.blockType, data.label);
  const colorClass = getBlockColorClass(data.blockType);
  const inputs = (data.inputs ?? {}) as Record<string, string>;
  const stepTitle = data.category ?? def.category;
  const stepKey = data.stepName ?? data.label ?? def.stepName;
  const modelId = String(inputs.model_id ?? "").trim();

  const inputRefs = useMemo(
    () => {
      const { nodes, edges, workflow } = useWorkflowStore.getState();
      return getDraggableInputRefs(id, data.blockType, data.label, workflow, nodes, edges);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [id, data.blockType, data.label, workflowSpec, nodeCount, edgeCount],
  );

  const outputRefs = useMemo(
    () => {
      const { nodes, edges } = useWorkflowStore.getState();
      return getStepOutputPortRefs(id, data.blockType, data.label, nodes, edges);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [id, data.blockType, data.label, nodeCount, edgeCount],
  );

  const blockDescription = useMemo(() => {
    const block = workflowRegistry.getBlock(data.blockType);
    if (!block) return "";
    return t(`blocks.items.${block.key}.description`, { defaultValue: "" });
  }, [data.blockType, t]);

  const handleShowStepJson = useCallback(() => {
    const snap = getWorkflowSnapshot();
    const { nodes, edges } = useWorkflowStore.getState();
    openJsonInspector(buildFullStepJsonString(id, snap, nodes, edges), t("stepJson"));
  }, [id, openJsonInspector, t]);

  const handleOpenBlockSource = useCallback(() => {
    const meta = getWorkflowBlockSourceMeta(data.blockType);
    if (!meta) {
      toast.info(t("blockSourceUnavailable"));
      return;
    }
    window.open(meta.blobUrl, "_blank", "noopener,noreferrer");
  }, [data.blockType, t]);

  const handleTest = useCallback(async () => {
    // 若当前是已保存的工作流（有 url_slug），优先走服务端真实单步执行；
    // 否则回退到本地子图测试。
    const urlSlug = useWorkflowStore.getState().urlSlug;
    const inputData = data.inputs ?? {};
    if (urlSlug) {
      try {
        const result = await runWorkflowStep(urlSlug, stepKey, inputData);
        openJsonInspector(
          JSON.stringify(
            {
              step: stepKey,
              status: result.status,
              inputs: result.inputs,
              outputs: result.outputs,
              error: result.error ?? null,
            },
            null,
            2,
          ),
          t("testResult"),
        );
        return;
      } catch (err) {
        toast.error(err instanceof Error ? err.message : t("stepTestServerFailed"));
        return;
      }
    }
    const resultJson = await runStepTest();
    if (resultJson) {
      openJsonInspector(resultJson, t("testResult"));
    }
    // 故意不依赖 data.inputs：它由画布外部控制，测试时从 store 实时读取。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runStepTest, openJsonInspector, t, stepKey]);

  const visibleFields = showAdvanced
    ? [...def.fields, ...(def.advancedFields ?? [])]
    : def.fields;

  const hasAdvanced = (def.advancedFields?.length ?? 0) > 0;

  if (def.customNodeComponent) {
    const CustomNode = def.customNodeComponent;
    return <CustomNode {...props} />;
  }

  const modelMissing =
    def.fields.some((f) => f.kind === "model" && f.required) && !modelId;

  return (
    <>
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
                {!expanded && def.outputs.length > 0 ? (
                  <div className="mt-1 text-[10px] text-muted-foreground">
                    {def.fields.length} in · {def.outputs.length} out
                  </div>
                ) : null}
              </div>
            </div>
            {modelMissing ? (
              <div
                className="flex h-7 w-7 shrink-0 cursor-help items-center justify-center rounded-full bg-pink-100 dark:bg-destructive/15"
                title={t("tips.missingRequiredFields")}
              >
                <i
                  className="far fa-exclamation-triangle text-xs text-pink-800 dark:text-destructive"
                  aria-hidden
                />
              </div>
            ) : null}
          </div>

          {showSelectedChrome && visibleFields.length > 0 ? (
            <div className="workflow-form-fields flex flex-col gap-2.5">
              {visibleFields.map((field) => (
                <WorkflowStepFieldRow
                  key={field.name}
                  field={field}
                  value={inputs[field.name] ?? ""}
                  onChange={(v) => setInput(field.name, v)}
                  onClear={() => setInput(field.name, "")}
                />
              ))}
              {hasAdvanced ? (
                <div className="border-t border-[var(--divider)]/60 pt-3">
                  <button
                    type="button"
                    className="flex h-8 w-full items-center justify-center gap-2 rounded-lg bg-[var(--surface-container)] px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                    onClick={() => setShowAdvanced((v) => !v)}
                  >
                    <i
                      className={cn(
                        "far text-sm",
                        showAdvanced ? "fa-chevron-down" : "fa-chevron-left",
                      )}
                      aria-hidden
                    />
                    {showAdvanced ? "Hide Additional Properties" : "Show Additional Properties"}
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}

          {showSelectedChrome && outputRefs.length > 0 ? (
            <div className="flex flex-col gap-1.5 border-t border-[var(--divider)]/60 pt-2">
              <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                {t("outputs")}
              </span>
              <div className="flex flex-wrap gap-1">
                {outputRefs.map((o) => (
                  <WorkflowPortChip
                    key={o.ref}
                    label={o.label}
                    icon={o.icon}
                    variant="output"
                    activation={o.activation}
                    dataRef={o.ref}
                  />
                ))}
              </div>
            </div>
          ) : null}

          {showSelectedChrome ? (
            <p className="text-center text-[10px] text-muted-foreground">
              Powered by{" "}
              <a
                href="https://github.com/Ascend-Computing-Visual-Platform/WAVE-cloud"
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
              onInfo={
                blockDescription
                  ? () =>
                      openJsonInspector(
                        JSON.stringify({ description: blockDescription }, null, 2),
                        t("blockInfo"),
                      )
                  : undefined
              }
              onShowJson={handleShowStepJson}
              onCode={handleOpenBlockSource}
              onTest={
                testRunning
                  ? undefined
                  : () => {
                      void handleTest();
                    }
              }
              className={cn(
                "step-node-toolbar nodrag nopan absolute bottom-full left-1/2 z-50 mb-2 -translate-x-1/2",
                !isDragging && motionEnterFromBottom,
              )}
            />
            <div className="absolute right-0 top-0 flex h-full translate-x-full flex-col justify-between gap-8 pl-3">
              <WorkflowStepInputsSidePanel refs={inputRefs} animate={!isDragging} />
              <WorkflowStepOutputsSidePanel outputs={outputRefs} animate={!isDragging} />
            </div>
          </>
        ) : null}
      </div>

    </>
  );
}

export const WorkflowStepNode = memo(
  WorkflowStepNodeSwitcher,
  (prev, next) => prev.id === next.id && prev.selected === next.selected && prev.data === next.data,
);
