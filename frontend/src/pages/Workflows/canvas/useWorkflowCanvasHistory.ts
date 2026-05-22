import { useCallback, useState } from "react";
import type { Edge, Node } from "@xyflow/react";
import type { RFNodeData } from "@/types/workflow";

export type FlowSnapshot = { nodes: Node<RFNodeData>[]; edges: Edge[] };

export function useWorkflowCanvasHistory(
  nodes: Node<RFNodeData>[],
  edges: Edge[],
  syncFromFlow: (nodes: Node<RFNodeData>[], edges: Edge[]) => void,
) {
  const [past, setPast] = useState<FlowSnapshot[]>([]);
  const [future, setFuture] = useState<FlowSnapshot[]>([]);

  const commitFlow = useCallback(
    (nextNodes: Node<RFNodeData>[], nextEdges: Edge[]) => {
      setPast((p) => [...p.slice(-49), { nodes, edges }]);
      setFuture([]);
      syncFromFlow(nextNodes, nextEdges);
    },
    [nodes, edges, syncFromFlow],
  );

  const restoreFlow = useCallback(
    (snap: FlowSnapshot) => {
      syncFromFlow(snap.nodes, snap.edges);
    },
    [syncFromFlow],
  );

  const undo = useCallback(() => {
    if (!past.length) return;
    const prev = past[past.length - 1]!;
    setPast((p) => p.slice(0, -1));
    setFuture((f) => [{ nodes, edges }, ...f]);
    restoreFlow(prev);
  }, [past, nodes, edges, restoreFlow]);

  const redo = useCallback(() => {
    if (!future.length) return;
    const next = future[0]!;
    setFuture((f) => f.slice(1));
    setPast((p) => [...p, { nodes, edges }]);
    restoreFlow(next);
  }, [future, nodes, edges, restoreFlow]);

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
