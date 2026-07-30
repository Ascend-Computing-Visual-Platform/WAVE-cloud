import type { Edge, Node } from "@xyflow/react";
import type { RFNodeData } from "@/types/workflow";
import type { WorkflowSpec } from "@/types/workspace";

const INPUT_ID = "$inputs";
const OUTPUT_ID = "$outputs";
const EMPTY_ID = "$emptyPrompt";
const GHOST_NODE_ID = "$connectionGhost";

/** Canonical React Flow node id for a workflow step (stable across spec ↔ canvas). */
export function workflowStepNodeId(name: string, index: number): string {
  const slug = (name.trim() || String(index))
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug ? `$steps.${slug}` : `$steps.step_${index}`;
}

export function isWorkflowStepNode(node: Pick<Node<RFNodeData>, "type">): boolean {
  return node.type === "workflow" || node.type === "workflowStep";
}

/** 将工作流步骤按顺序串联：Input → steps → Output */
export function buildAutoConnectedEdges(nodes: Node<RFNodeData>[]): Edge[] {
  const stepIds = nodes.filter((n) => isWorkflowStepNode(n)).map((n) => n.id);
  if (!stepIds.length) return [];

  const edges: Edge[] = [
    { id: `e-auto-in-${stepIds[0]!}`, source: INPUT_ID, target: stepIds[0]! },
  ];
  for (let i = 0; i < stepIds.length - 1; i++) {
    edges.push({
      id: `e-auto-${stepIds[i]!}-${stepIds[i + 1]!}`,
      source: stepIds[i]!,
      target: stepIds[i + 1]!,
    });
  }
  edges.push({
    id: `e-auto-out-${stepIds[stepIds.length - 1]!}`,
    source: stepIds[stepIds.length - 1]!,
    target: OUTPUT_ID,
  });
  return edges;
}

export function specToFlow(spec: WorkflowSpec): { nodes: Node<RFNodeData>[]; edges: Edge[] } {
  const pos = spec._positions;
  const uiNodes = spec.metadata?.ui?.nodes;
  const uiEdges = spec.metadata?.ui?.edges;
  const reservedNodeIds = new Set([
    INPUT_ID,
    OUTPUT_ID,
    EMPTY_ID,
    GHOST_NODE_ID,
  ]);
  const savedStepIds = Object.keys(uiNodes ?? {}).filter(
    (id) => !reservedNodeIds.has(id),
  );
  const nodes: Node<RFNodeData>[] = [
    {
      id: INPUT_ID,
      type: "workflowInput",
      position: uiNodes?.[INPUT_ID] ?? pos?.[INPUT_ID] ?? { x: 0, y: -250 },
      data: { label: "", blockType: "workflowInput", inputs: {} },
    },
    {
      id: OUTPUT_ID,
      type: "workflowOutput",
      position: uiNodes?.[OUTPUT_ID] ?? pos?.[OUTPUT_ID] ?? { x: 0, y: 500 },
      data: { label: "", blockType: "workflowOutput", outputs: {} },
    },
  ];
  const edges: Edge[] = [];
  const hasSteps = (spec.steps?.length ?? 0) > 0;
  if (!hasSteps) {
    nodes.push({
      id: EMPTY_ID,
      type: "emptyPrompt",
      position: uiNodes?.[EMPTY_ID] ?? pos?.[EMPTY_ID] ?? { x: -148, y: 75 },
      data: { label: "", blockType: "prompt" },
    });
  } else {
    spec.steps.forEach((step, i) => {
      const canonicalId = workflowStepNodeId(step.name || String(i), i);
      const id =
        savedStepIds.find((savedId) => savedId === canonicalId) ??
        (savedStepIds.length === spec.steps.length
          ? savedStepIds[i]
          : undefined) ??
        canonicalId;
      const savedPos = pos?.steps?.[i];
      nodes.push({
        id,
        type: "workflowStep",
        position: uiNodes?.[id] ?? savedPos ?? { x: -100 + i * 220, y: 80 },
        data: {
          label: step.name || step.type,
          blockType: step.type,
          stepName: step.name,
          inputs: step.inputs,
          outputs: step.outputs,
        },
      });
      const prev =
        i === 0
          ? INPUT_ID
          : nodes[nodes.length - 2]!.id;
      edges.push({ id: `e-${prev}-${id}`, source: prev, target: id });
    });
    const last = nodes[nodes.length - 1]!.id;
    edges.push({ id: `e-${last}-out`, source: last, target: OUTPUT_ID });
  }

  const restoredEdges = Array.isArray(uiEdges)
    ? uiEdges.map((edge) => ({
        id: edge.id,
        source: edge.source,
        target: edge.target,
        sourceHandle: edge.sourceHandle ?? undefined,
        targetHandle: edge.targetHandle ?? undefined,
      }))
    : edges;

  return { nodes, edges: restoredEdges };
}

const DEFAULT_WORKFLOW_INPUTS: WorkflowSpec["inputs"] = [
  { type: "WorkflowImage", name: "image" },
];

export function flowToSpec(
  nodes: Node<RFNodeData>[],
  existingInputs: WorkflowSpec["inputs"] = DEFAULT_WORKFLOW_INPUTS,
  existingOutputs: WorkflowSpec["outputs"] = [],
): WorkflowSpec {
  const stepNodes = nodes.filter(
    (n) => isWorkflowStepNode(n) && n.id !== INPUT_ID && n.id !== OUTPUT_ID,
  );
  const steps = stepNodes.map((n) => ({
    type: n.data.blockType,
    name: n.data.label,
    inputs: n.data.inputs,
    outputs: n.data.outputs,
  }));

  // Persist node positions so the canvas layout survives save/load roundtrips
  const positions: Record<string, unknown> = {};
  const nodePositions = new Map(nodes.map((n) => [n.id, n.position]));
  const inputPos = nodePositions.get(INPUT_ID);
  const outputPos = nodePositions.get(OUTPUT_ID);
  const emptyPos = nodePositions.get(EMPTY_ID);
  if (inputPos) positions[INPUT_ID] = inputPos;
  if (outputPos) positions[OUTPUT_ID] = outputPos;
  if (emptyPos) positions[EMPTY_ID] = emptyPos;
  const stepPositions: Record<number, { x: number; y: number }> = {};
  stepNodes.forEach((n, i) => {
    stepPositions[i] = n.position;
  });
  if (Object.keys(stepPositions).length > 0) positions["steps"] = stepPositions;

  return {
    version: "1.0",
    /** Inputs 仅由 Inputs 节点 UI 维护；画布 sync 时保留已有列表。 */
    inputs: existingInputs.length > 0 ? existingInputs : DEFAULT_WORKFLOW_INPUTS,
    steps,
    /** Outputs 仅由 Outputs 节点 UI 维护；画布 sync 时保留已有列表。 */
    outputs: existingOutputs,
    _positions: positions,
  };
}

export { INPUT_ID, OUTPUT_ID, EMPTY_ID, GHOST_NODE_ID };
