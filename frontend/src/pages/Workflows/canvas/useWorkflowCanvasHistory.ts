import { useCallback, useState } from "react";
import type { Edge, Node } from "@xyflow/react";
import { useWorkflowStore } from "@/stores/workflowStore";
import type { RFNodeData } from "@/types/workflow";

export type FlowSnapshot = { nodes: Node<RFNodeData>[]; edges: Edge[] };

export function useWorkflowCanvasHistory(
  _nodes: Node<RFNodeData>[],
  _edges: Edge[],
  syncFromFlow: (nodes: Node<RFNodeData>[], edges: Edge[]) => void,
) {
  const [past, setPast] = useState<FlowSnapshot[]>([]);
  const [future, setFuture] = useState<FlowSnapshot[]>([]);

  const commitFlow = useCallback(
    (nextNodes: Node<RFNodeData>[], nextEdges: Edge[]) => {
      const { nodes: curNodes, edges: curEdges } = useWorkflowStore.getState();
      setPast((p) => [...p.slice(-49), { nodes: curNodes, edges: curEdges }]);
      setFuture([]);
      syncFromFlow(nextNodes, nextEdges);
    },
    [syncFromFlow],
  );

  const restoreFlow = useCallback(
    (snap: FlowSnapshot) => {
      syncFromFlow(snap.nodes, snap.edges);
    },
    [syncFromFlow],
  );

  const undo = useCallback(() => {
    if (!past.length) return;
    const prev = past[past.length - 1];
    const { nodes: curNodes, edges: curEdges } = useWorkflowStore.getState();
    setPast((p) => p.slice(0, -1));
    setFuture((f) => [{ nodes: curNodes, edges: curEdges }, ...f]);
    restoreFlow(prev!);
  }, [past, restoreFlow]);

  const redo = useCallback(() => {
    if (!future.length) return;
    const next = future[0];
    const { nodes: curNodes, edges: curEdges } = useWorkflowStore.getState();
    setFuture((f) => f.slice(1));
    setPast((p) => [...p, { nodes: curNodes, edges: curEdges }]);
    restoreFlow(next!);
  }, [future, restoreFlow]);

  const clearHistory = useCallback(() => {
    setPast([]);
    setFuture([]);
  }, []);

  return {
    past,
    future,
    commitFlow,
    undo,
    redo,
    clearHistory,
  };
}
