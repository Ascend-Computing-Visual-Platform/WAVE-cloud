import type { Edge, Node } from "@xyflow/react";
import { INPUT_ID, isWorkflowStepNode, workflowStepNodeId } from "@/lib/workflowAdapter";
import type { RFNodeData } from "@/types/workflow";
import type { WorkflowSpec } from "@/types/workspace";

/** Build a workflow spec containing only steps on paths from $inputs to targetNodeId. */
export function buildSubgraphToStep(
  nodes: Node<RFNodeData>[],
  edges: Edge[],
  targetNodeId: string,
): WorkflowSpec | null {
  const target = nodes.find((n) => n.id === targetNodeId);
  if (!target || !isWorkflowStepNode(target)) return null;

  const stepIdsOnPath = collectPathStepIds(targetNodeId, edges);
  if (!stepIdsOnPath.includes(targetNodeId)) {
    stepIdsOnPath.push(targetNodeId);
  }

  const ordered = topologicalStepOrder(stepIdsOnPath, edges);
  const steps = ordered
    .map((id) => nodes.find((n) => n.id === id))
    .filter((n): n is Node<RFNodeData> => !!n && isWorkflowStepNode(n))
    .map((n, i) => ({
      type: n.data.blockType,
      name: String(n.data.stepName ?? n.data.label ?? workflowStepNodeId(String(i), i)).replace(
        /^\$steps\./,
        "",
      ),
      inputs: n.data.inputs ?? {},
      outputs: n.data.outputs ?? {},
    }));

  return {
    version: "1.0",
    inputs: [{ type: "WorkflowImage", name: "image" }],
    steps,
    outputs: [],
  };
}

function collectPathStepIds(targetId: string, edges: Edge[]): string[] {
  const reverseAdj = new Map<string, string[]>();
  for (const e of edges) {
    const list = reverseAdj.get(e.target) ?? [];
    list.push(e.source);
    reverseAdj.set(e.target, list);
  }

  const onPath = new Set<string>();
  const stack = [targetId];
  while (stack.length) {
    const id = stack.pop()!;
    if (onPath.has(id)) continue;
    onPath.add(id);
    if (id.startsWith("$steps.")) {
      for (const pred of reverseAdj.get(id) ?? []) {
        if (pred === INPUT_ID || pred.startsWith("$steps.")) stack.push(pred);
      }
    }
  }

  return [...onPath].filter((id) => id.startsWith("$steps."));
}

function topologicalStepOrder(stepIds: string[], edges: Edge[]): string[] {
  const idSet = new Set(stepIds);
  const indegree = new Map<string, number>();
  const adj = new Map<string, string[]>();

  for (const id of stepIds) {
    indegree.set(id, 0);
    adj.set(id, []);
  }

  for (const e of edges) {
    if (!idSet.has(e.source) || !idSet.has(e.target)) continue;
    adj.get(e.source)!.push(e.target);
    indegree.set(e.target, (indegree.get(e.target) ?? 0) + 1);
  }

  const queue = stepIds.filter((id) => (indegree.get(id) ?? 0) === 0);
  const sorted: string[] = [];
  while (queue.length) {
    const id = queue.shift()!;
    sorted.push(id);
    for (const next of adj.get(id) ?? []) {
      const d = (indegree.get(next) ?? 1) - 1;
      indegree.set(next, d);
      if (d === 0) queue.push(next);
    }
  }

  return sorted.length === stepIds.length ? sorted : stepIds;
}
