import { useCallback, useRef, type MutableRefObject } from "react";
import { useTranslation } from "react-i18next";
import type { Edge, Node } from "@xyflow/react";
import { toast } from "sonner";
import { workflowStepNodeId } from "@/lib/workflowAdapter";
import { useWorkflowStore } from "@/stores/workflowStore";
import type { RFNodeData } from "@/types/workflow";
import type { WorkflowBlockItem } from "./workflowBlockCatalog";
import type { BuilderAssistMode } from "./builderAssist";
import type { WorkflowCanvasActions } from "./canvasContext";

type BlockCanvasActions = Pick<
  WorkflowCanvasActions,
  "addBlockFromPicker" | "dismissGhost" | "deleteWorkflowStep" | "insertBlockOnEdge"
>;
import { createStepNodeData } from "./workflowStepSchemas";
import {
  GHOST_EDGE_ID,
  GHOST_NODE_ID,
  addWorkflowBlockAt,
  addWorkflowBlockSplitEdge,
  createGhostEdgesForEdgeSplit,
  createGhostNodeForEdgeSplit,
  flowMidpoint,
  ghostAnchorPosition,
  removeWorkflowStep,
  selectSingleWorkflowNode,
  stripGhostFromFlow,
} from "./workflowCanvasConnection";
import { clearRefsToStep } from "./workflowPortBinding";

type CommitFlow = (nodes: Node<RFNodeData>[], edges: Edge[]) => void;

type ApplyAssistEdges = (
  nextNodes: Node<RFNodeData>[],
  nextEdges: Edge[],
  mode: BuilderAssistMode,
) => Edge[];

export function useWorkflowCanvasBlockActions({
  locked,
  assistMode,
  commitFlow,
  applyAssistEdges,
  suppressPaneClickRef,
}: {
  locked: boolean;
  assistMode: BuilderAssistMode;
  commitFlow: CommitFlow;
  applyAssistEdges: ApplyAssistEdges;
  suppressPaneClickRef: MutableRefObject<boolean>;
}) {
  const { t } = useTranslation("workflows");
  const nodeIdSeq = useRef(0);

  const dismissGhost = useCallback(() => {
    suppressPaneClickRef.current = false;
    const { nodes: n, edges: e } = useWorkflowStore.getState();
    const stripped = stripGhostFromFlow(n, e);
    commitFlow(stripped.nodes, stripped.edges);
  }, [commitFlow, suppressPaneClickRef]);

  const deleteWorkflowStep = useCallback(
    (stepId: string) => {
      suppressPaneClickRef.current = false;
      const { nodes: n, edges: e } = useWorkflowStore.getState();
      const cleared = clearRefsToStep(stepId, n);
      const next = removeWorkflowStep(cleared, e, stepId);
      commitFlow(next.nodes, next.edges);
      toast.success(t("toast.blockDeleted"));
    },
    [commitFlow, suppressPaneClickRef, t],
  );

  const addBlockFromPicker = useCallback(
    (block: WorkflowBlockItem, anchor?: { x: number; y: number }) => {
      const { nodes: n, edges: e } = useWorkflowStore.getState();
      const ghost = n.find((node) => node.id === GHOST_NODE_ID);
      const pending = ghost?.data.pendingSource;
      if (!pending) return;

      suppressPaneClickRef.current = true;
      nodeIdSeq.current += 1;
      const stepData = createStepNodeData(block);
      const newId = workflowStepNodeId(stepData.stepName ?? block.label, nodeIdSeq.current);
      const position = anchor
        ? ghostAnchorPosition(anchor)
        : (ghost?.position ?? { x: 0, y: 0 });

      const pendingTarget = ghost?.data.pendingTarget;
      const isEdgeSplit = Boolean(ghost?.data.splitEdgeId && pending && pendingTarget);

      const next =
        isEdgeSplit && pending && pendingTarget
          ? addWorkflowBlockSplitEdge(n, e, {
            endpoints: {
              source: pending.nodeId,
              target: pendingTarget.nodeId,
              sourceHandle: pending.handleId,
              targetHandle: pendingTarget.handleId,
            },
            type: block.type,
            label: block.label,
            position,
            newId,
          })
          : addWorkflowBlockAt(n, e, {
              type: block.type,
              label: block.label,
              position,
              connectFrom: pending.nodeId,
              newId,
            });
      if (!next) return;

      const wiredEdges = isEdgeSplit
        ? applyAssistEdges(next.nodes, next.edges, assistMode)
        : next.edges;
      commitFlow(selectSingleWorkflowNode(next.nodes, newId), wiredEdges);
      window.setTimeout(() => {
        suppressPaneClickRef.current = false;
      }, 0);
      if (assistMode === "quick") {
        toast.info(t("toast.blockInserted"));
      }
    },
    [commitFlow, assistMode, applyAssistEdges, suppressPaneClickRef, t],
  );

  const insertBlockOnEdge = useCallback(
    (edgeId: string) => {
      if (locked) return;
      const { nodes: n, edges: e } = useWorkflowStore.getState();
      const edge = e.find((ed) => ed.id === edgeId);
      if (!edge || edge.id === GHOST_EDGE_ID) return;
      const sourceNode = n.find((node) => node.id === edge.source);
      const targetNode = n.find((node) => node.id === edge.target);
      if (!sourceNode || !targetNode) return;

      suppressPaneClickRef.current = true;
      const stripped = stripGhostFromFlow(n, e);
      const mid = flowMidpoint(sourceNode.position, targetNode.position);
      const withoutEdge = stripped.edges.filter((ed) => ed.id !== edgeId);
      const ghost = createGhostNodeForEdgeSplit(mid, edge);
      commitFlow(
        selectSingleWorkflowNode(
          [...stripped.nodes, ghost],
          GHOST_NODE_ID,
        ),
        [...withoutEdge, ...createGhostEdgesForEdgeSplit(edge)],
      );
      window.setTimeout(() => {
        suppressPaneClickRef.current = false;
      }, 0);
    },
    [locked, commitFlow, suppressPaneClickRef],
  );

  const canvasActions: BlockCanvasActions = {
    addBlockFromPicker,
    dismissGhost,
    deleteWorkflowStep,
    insertBlockOnEdge,
  };

  return { canvasActions, dismissGhost, nodeIdSeqRef: nodeIdSeq };
}
