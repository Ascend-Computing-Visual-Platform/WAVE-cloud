import type { Edge, Node } from "@xyflow/react";
import type { RFNodeData } from "@/types/workflow";
import type { WorkflowSpec } from "@/types/workspace";

function stableNode(node: Node<RFNodeData>): Node<RFNodeData> {
  const next = { ...node };
  delete next.selected;
  delete next.dragging;
  delete next.measured;
  delete next.resizing;
  return next;
}

function stableEdge(edge: Edge): Edge {
  const next = { ...edge };
  delete next.selected;
  return next;
}

export function captureWorkflowSnapshot(
  workflow: WorkflowSpec,
  nodes: Node<RFNodeData>[],
  edges: Edge[],
): string {
  return JSON.stringify({
    workflow,
    nodes: nodes.map(stableNode),
    edges: edges.map(stableEdge),
  });
}

export function parseWorkflowSnapshot(snapshot: string): {
  workflow: WorkflowSpec;
  nodes: Node<RFNodeData>[];
  edges: Edge[];
} {
  return JSON.parse(snapshot) as {
    workflow: WorkflowSpec;
    nodes: Node<RFNodeData>[];
    edges: Edge[];
  };
}

export function isWorkflowSnapshotDirty(
  snapshot: string | null,
  workflow: WorkflowSpec,
  nodes: Node<RFNodeData>[],
  edges: Edge[],
): boolean {
  if (!snapshot) return false;
  return captureWorkflowSnapshot(workflow, nodes, edges) !== snapshot;
}
