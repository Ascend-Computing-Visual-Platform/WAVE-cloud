import { useCallback, useRef, useState } from "react";
import type { Edge, Node } from "@xyflow/react";
import { useWorkflowStore } from "@/stores/workflowStore";
import type { RFNodeData } from "@/types/workflow";
import type { WorkflowSpec } from "@/types/workspace";

export type FlowSnapshot = {
  workflow: WorkflowSpec;
  nodes: Node<RFNodeData>[];
  edges: Edge[];
};

export function cloneFlowSnapshot(
  workflow: WorkflowSpec,
  nodes: Node<RFNodeData>[],
  edges: Edge[],
): FlowSnapshot {
  return {
    workflow: JSON.parse(JSON.stringify(workflow)) as WorkflowSpec,
    nodes: nodes.map((node) => ({
      ...node,
      position: { ...node.position },
      data: { ...node.data },
    })),
    edges: edges.map((edge) => ({ ...edge })),
  };
}

function snapshotsMatch(a: FlowSnapshot, b: FlowSnapshot): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function useWorkflowCanvasHistory(
  syncFromFlow: (nodes: Node<RFNodeData>[], edges: Edge[]) => void,
) {
  const [past, setPast] = useState<FlowSnapshot[]>([]);
  const [future, setFuture] = useState<FlowSnapshot[]>([]);
  const pastRef = useRef<FlowSnapshot[]>([]);
  const futureRef = useRef<FlowSnapshot[]>([]);

  const updatePast = useCallback((next: FlowSnapshot[]) => {
    pastRef.current = next;
    setPast(next);
  }, []);

  const updateFuture = useCallback((next: FlowSnapshot[]) => {
    futureRef.current = next;
    setFuture(next);
  }, []);

  const commitFlow = useCallback(
    (
      nextNodes: Node<RFNodeData>[],
      nextEdges: Edge[],
      previous?: FlowSnapshot,
    ) => {
      const {
        workflow,
        nodes: curNodes,
        edges: curEdges,
      } = useWorkflowStore.getState();
      const before =
        previous ?? cloneFlowSnapshot(workflow, curNodes, curEdges);
      const after = cloneFlowSnapshot(workflow, nextNodes, nextEdges);
      if (snapshotsMatch(before, after)) return false;

      updatePast([...pastRef.current.slice(-49), before]);
      updateFuture([]);
      syncFromFlow(nextNodes, nextEdges);
      return true;
    },
    [syncFromFlow, updateFuture, updatePast],
  );

  const restoreFlow = useCallback(
    (snap: FlowSnapshot) => {
      const restored = cloneFlowSnapshot(
        snap.workflow,
        snap.nodes,
        snap.edges,
      );
      useWorkflowStore.setState({
        workflow: restored.workflow,
        nodes: restored.nodes,
        edges: restored.edges,
      });
    },
    [],
  );

  const undo = useCallback(() => {
    const currentPast = pastRef.current;
    if (!currentPast.length) return;
    const prev = currentPast[currentPast.length - 1]!;
    const {
      workflow,
      nodes: curNodes,
      edges: curEdges,
    } = useWorkflowStore.getState();
    updatePast(currentPast.slice(0, -1));
    updateFuture([
      cloneFlowSnapshot(workflow, curNodes, curEdges),
      ...futureRef.current,
    ]);
    restoreFlow(prev);
  }, [restoreFlow, updateFuture, updatePast]);

  const redo = useCallback(() => {
    const currentFuture = futureRef.current;
    if (!currentFuture.length) return;
    const next = currentFuture[0]!;
    const {
      workflow,
      nodes: curNodes,
      edges: curEdges,
    } = useWorkflowStore.getState();
    updateFuture(currentFuture.slice(1));
    updatePast([
      ...pastRef.current.slice(-49),
      cloneFlowSnapshot(workflow, curNodes, curEdges),
    ]);
    restoreFlow(next);
  }, [restoreFlow, updateFuture, updatePast]);

  const clearHistory = useCallback(() => {
    updatePast([]);
    updateFuture([]);
  }, [updateFuture, updatePast]);

  return {
    past,
    future,
    commitFlow,
    undo,
    redo,
    clearHistory,
  };
}
