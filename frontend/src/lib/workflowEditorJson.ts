import type { Edge, Node } from "@xyflow/react";
import {
  EMPTY_ID,
  GHOST_NODE_ID,
  INPUT_ID,
  OUTPUT_ID,
  specToFlow,
  workflowStepNodeId,
} from "@/lib/workflowAdapter";
import type { RFNodeData } from "@/types/workflow";
import type { WorkflowSpec } from "@/types/workspace";

export type WorkflowEditorDocument = WorkflowSpec & {
  metadata?: {
    ui?: {
      nodes?: Record<string, { x: number; y: number }>;
      edges?: Array<{
        id: string;
        source: string;
        target: string;
        sourceHandle?: string | null;
        targetHandle?: string | null;
      }>;
      groups?: unknown[];
    };
  };
};

export function workflowToEditorDocument(
  workflow: WorkflowSpec,
  nodes: Node<RFNodeData>[],
  edges: Edge[],
): WorkflowEditorDocument {
  return {
    ...workflow,
    metadata: {
      ui: {
        nodes: Object.fromEntries(
          nodes.map((n) => [n.id, { x: n.position.x, y: n.position.y }]),
        ),
        edges: edges.map((e) => ({
          id: e.id,
          source: e.source,
          target: e.target,
          sourceHandle: e.sourceHandle ?? null,
          targetHandle: e.targetHandle ?? null,
        })),
        groups: [],
      },
    },
  };
}

export function formatWorkflowEditorJson(doc: WorkflowEditorDocument): string {
  return JSON.stringify(doc, null, 2);
}

export function parseWorkflowEditorJson(text: string): WorkflowEditorDocument {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (e) {
    const msg = e instanceof SyntaxError ? e.message : "JSON 语法错误";
    throw new Error(msg, { cause: e });
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("根节点必须是 JSON 对象");
  }
  return parsed as WorkflowEditorDocument;
}

/** 校验工作流结构；通过返回 null，否则返回可读错误信息 */
export function validateWorkflowEditorDocument(doc: WorkflowEditorDocument): string | null {
  if (doc.version !== undefined && typeof doc.version !== "string") {
    return '"version" 必须是字符串';
  }
  for (const key of ["inputs", "steps", "outputs"] as const) {
    const arr = doc[key];
    if (arr === undefined) continue;
    if (!Array.isArray(arr)) {
      return `"${key}" 必须是数组`;
    }
    for (let i = 0; i < arr.length; i++) {
      const item = arr[i];
      if (!item || typeof item !== "object" || Array.isArray(item)) {
        return `"${key}[${i}]" 必须是对象`;
      }
      const row = item as Record<string, unknown>;
      if (typeof row.type !== "string" || !row.type.trim()) {
        return `"${key}[${i}].type" 必须是非空字符串`;
      }
      if (typeof row.name !== "string" || !row.name.trim()) {
        return `"${key}[${i}].name" 必须是非空字符串`;
      }
    }
  }
  return null;
}

const RESERVED_NODE_IDS = new Set([
  INPUT_ID,
  OUTPUT_ID,
  EMPTY_ID,
  GHOST_NODE_ID,
]);

function buildNodesFromUi(
  spec: WorkflowSpec,
  uiNodes: Record<string, { x: number; y: number }>,
): Node<RFNodeData>[] {
  const { nodes: defaults } = specToFlow(spec);
  const defaultById = new Map(defaults.map((n) => [n.id, n]));
  const stepIds = Object.keys(uiNodes).filter((id) => !RESERVED_NODE_IDS.has(id));

  const nodes: Node<RFNodeData>[] = [];

  for (const reserved of [INPUT_ID, OUTPUT_ID] as const) {
    const base = defaultById.get(reserved);
    const pos = uiNodes[reserved];
    if (base) {
      nodes.push(pos ? { ...base, position: { x: pos.x, y: pos.y } } : base);
    }
  }

  spec.steps.forEach((step, i) => {
    const canonicalId = workflowStepNodeId(step.name || String(i), i);
    const id =
      stepIds.find((sid) => sid === canonicalId) ??
      stepIds[i] ??
      canonicalId;
    const pos = uiNodes[id] ?? { x: -100 + i * 220, y: 80 };
    nodes.push({
      id,
      type: "workflow",
      position: { x: pos.x, y: pos.y },
      data: {
        label: step.name,
        blockType: step.type,
        inputs: step.inputs,
        outputs: step.outputs,
      },
    });
  });

  if (spec.steps.length === 0 && uiNodes[EMPTY_ID]) {
    const empty = defaultById.get(EMPTY_ID);
    if (empty) {
      const pos = uiNodes[EMPTY_ID];
      nodes.push(
        pos ? { ...empty, position: { x: pos.x, y: pos.y } } : empty,
      );
    }
  }

  return nodes;
}

export function applyWorkflowEditorDocument(
  doc: WorkflowEditorDocument,
  setWorkflow: (wf: WorkflowSpec) => void,
  syncFromFlow: (nodes: Node<RFNodeData>[], edges: Edge[]) => void,
): void {
  const spec: WorkflowSpec = {
    version: doc.version ?? "1.0",
    inputs: Array.isArray(doc.inputs) ? doc.inputs : [],
    steps: Array.isArray(doc.steps) ? doc.steps : [],
    outputs: Array.isArray(doc.outputs) ? doc.outputs : [],
  };
  setWorkflow(spec);

  const uiNodes = doc.metadata?.ui?.nodes;
  const uiEdges = doc.metadata?.ui?.edges;

  if (uiNodes && typeof uiNodes === "object" && uiEdges && uiEdges.length > 0) {
    const nodes = buildNodesFromUi(spec, uiNodes);
    const edges = uiEdges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      sourceHandle: e.sourceHandle ?? undefined,
      targetHandle: e.targetHandle ?? undefined,
    }));
    syncFromFlow(nodes, edges);
    return;
  }

  const { nodes: baseNodes, edges: baseEdges } = specToFlow(spec);
  const nodes =
    uiNodes && typeof uiNodes === "object"
      ? baseNodes.map((n) => {
          const pos = uiNodes[n.id];
          return pos ? { ...n, position: { x: pos.x, y: pos.y } } : n;
        })
      : baseNodes;

  const edges =
    uiEdges && Array.isArray(uiEdges) && uiEdges.length > 0
      ? uiEdges.map((e) => ({
          id: e.id,
          source: e.source,
          target: e.target,
          sourceHandle: e.sourceHandle ?? undefined,
          targetHandle: e.targetHandle ?? undefined,
        }))
      : baseEdges;

  syncFromFlow(nodes, edges);
}
