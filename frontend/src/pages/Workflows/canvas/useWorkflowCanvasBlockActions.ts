import { useCallback, useRef, type MutableRefObject } from "react";
import type { Edge, Node } from "@xyflow/react";
import { toast } from "sonner";
import { OUTPUT_ID, workflowStepNodeId } from "@/lib/workflowAdapter";
import { useWorkflowStore } from "@/stores/workflowStore";
import type { RFNodeData } from "@/types/workflow";
import type { WorkflowBlockItem } from "./workflowBlockCatalog";
import type { BuilderAssistMode } from "./builderAssist";
import type { WorkflowCanvasActions } from "./canvasContext";
import { createStepNodeData } from "./workflowStepSchemas";
import {
  GHOST_EDGE_ID,
  GHOST_NODE_ID,
  addWorkflowBlockAt,
  addWorkflowBlockSplitEdge,
  createGhostNodeForEdgeSplit,
  flowMidpoint,
  ghostAnchorPosition,
  removeWorkflowStep,
  selectSingleWorkflowNode,
  stripGhostFromFlow,
} from "./workflowCanvasConnection";

type CommitFlow = (nodes: Node<RFNodeData>[], edges: Edge[]) => void;

type ApplyAssistEdges = (
  nextNodes: Node<RFNodeData>[],
  nextEdges: Edge[],
  mode: BuilderAssistMode,
) => Edge[];

export function useWorkflowCanvasBlockActions({
  nodes,
  edges,
  locked,
  assistMode,
  commitFlow,
  applyAssistEdges,
  suppressPaneClickRef,
}: {
  nodes: Node<RFNodeData>[];
  edges: Edge[];
  locked: boolean;
  assistMode: BuilderAssistMode;
  commitFlow: CommitFlow;
  applyAssistEdges: ApplyAssistEdges;
  suppressPaneClickRef: MutableRefObject<boolean>;
}) {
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
      const next = removeWorkflowStep(n, e, stepId);
      commitFlow(next.nodes, next.edges);
      toast.success("已删除块");
    },
    [commitFlow, suppressPaneClickRef],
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

      const splitEdgeId = ghost?.data.splitEdgeId;
      const pendingTarget = ghost?.data.pendingTarget;

      const next =
        splitEdgeId && pendingTarget
          ? addWorkflowBlockSplitEdge(n, e, {
              edgeId: splitEdgeId,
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
              outputId: OUTPUT_ID,
            });
      if (!next) return;

      const wiredEdges = applyAssistEdges(next.nodes, next.edges, assistMode);
      commitFlow(selectSingleWorkflowNode(next.nodes, newId), wiredEdges);
      window.setTimeout(() => {
        suppressPaneClickRef.current = false;
      }, 0);
      if (assistMode === "quick") {
        toast.info("已插入块；可在 Builder Assist 中选择 Auto 以应用自动连线");
      }
    },
    [commitFlow, assistMode, applyAssistEdges, suppressPaneClickRef],
  );

  const insertBlockOnEdge = useCallback(
    (edgeId: string) => {
      if (locked) return;
      const edge = edges.find((e) => e.id === edgeId);
      if (!edge || edge.id === GHOST_EDGE_ID) return;
      const sourceNode = nodes.find((n) => n.id === edge.source);
      const targetNode = nodes.find((n) => n.id === edge.target);
      if (!sourceNode || !targetNode) return;

      const stripped = stripGhostFromFlow(nodes, edges);
      const mid = flowMidpoint(sourceNode.position, targetNode.position);
      const withoutEdge = stripped.edges.filter((e) => e.id !== edgeId);
      commitFlow(
        [...stripped.nodes, createGhostNodeForEdgeSplit(mid, edge)],
        withoutEdge,
      );
    },
    [locked, nodes, edges, commitFlow],
  );

  const canvasActions: WorkflowCanvasActions = {
    addBlockFromPicker,
    dismissGhost,
    deleteWorkflowStep,
    insertBlockOnEdge,
  };

  return { canvasActions, dismissGhost, nodeIdSeqRef: nodeIdSeq };
}
