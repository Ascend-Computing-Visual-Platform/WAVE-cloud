import type { Edge, Node } from "@xyflow/react";
import { INPUT_ID, OUTPUT_ID } from "@/lib/workflowAdapter";
import type { RFNodeData } from "@/types/workflow";

/** 将工作流步骤按顺序串联：Input → steps → Output */
export function buildAutoConnectedEdges(nodes: Node<RFNodeData>[]): Edge[] {
  const stepIds = nodes.filter((n) => n.type === "workflow").map((n) => n.id);
  if (!stepIds.length) return [];

  const edges: Edge[] = [
    { id: `e-auto-in-${stepIds[0]}`, source: INPUT_ID, target: stepIds[0]! },
  ];
  for (let i = 0; i < stepIds.length - 1; i++) {
    edges.push({
      id: `e-auto-${stepIds[i]}-${stepIds[i + 1]}`,
      source: stepIds[i]!,
      target: stepIds[i + 1]!,
    });
  }
  edges.push({
    id: `e-auto-out-${stepIds[stepIds.length - 1]}`,
    source: stepIds[stepIds.length - 1]!,
    target: OUTPUT_ID,
  });
  return edges;
}
