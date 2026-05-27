import type { Edge, Node } from "@xyflow/react";
import type { RFNodeData } from "@/types/workflow";
import type { WorkflowSpec } from "@/types/workspace";

export function captureWorkflowSnapshot(
  workflow: WorkflowSpec,
  nodes: Node<RFNodeData>[],
  edges: Edge[],
): string {
  return JSON.stringify({ workflow, nodes, edges });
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
