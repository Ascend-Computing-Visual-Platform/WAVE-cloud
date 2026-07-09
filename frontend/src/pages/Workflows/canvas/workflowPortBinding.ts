import type { Edge, Node } from "@xyflow/react";
import { INPUT_ID, OUTPUT_ID, isWorkflowStepNode } from "@/lib/workflowAdapter";
import type { RFNodeData } from "@/types/workflow";
import type { StepField } from "../registry/types";
import {
  isPortBindableField,
  VALUE_FIELD_OUTPUT_ALIASES,
} from "./workflowBindableFields";
import { getStepDefinition } from "./workflowStepSchemas";

export const OUTPUT_FIELD_ALIASES: Record<string, string[]> = {
  predictions: ["predictions"],
  image: ["image", "images"],
  images: ["images", "image"],
  masks: ["masks", "mask"],
  mask: ["mask", "masks"],
  model_id: ["model_id", "model"],
  model: ["model", "model_id"],
  text: ["text"],
  output: ["output"],
  embeddings: ["embeddings"],
  depth_map: ["depth_map"],
};

export type PortBinding = { fieldName: string; ref: string };

export type BindValidationResult = { ok: boolean; errors: string[] };

export function formatStepOutputRef(sourceNodeId: string, outputName: string): string {
  return `${sourceNodeId}.${outputName}`;
}

export function parseStepOutputRef(
  ref: string,
): { sourceNodeId: string; outputName: string } | null {
  const trimmed = ref.trim();
  if (!trimmed.startsWith("$steps.")) return null;
  const dot = trimmed.lastIndexOf(".");
  if (dot <= "$steps.".length) return null;
  return {
    sourceNodeId: trimmed.slice(0, dot),
    outputName: trimmed.slice(dot + 1),
  };
}

export function fieldNamesForOutput(outputName: string): string[] {
  return OUTPUT_FIELD_ALIASES[outputName] ?? [outputName];
}

export function isOutputCompatibleWithField(
  outputName: string,
  field: Pick<StepField, "kind" | "name">,
): boolean {
  if (!isPortBindableField(field as StepField)) return false;
  if (field.kind === "image_ref") {
    const allowed = fieldNamesForOutput(outputName);
    return allowed.includes(field.name);
  }
  const byField = VALUE_FIELD_OUTPUT_ALIASES[field.name];
  if (byField?.includes(outputName)) return true;
  const byOutput = fieldNamesForOutput(outputName);
  return byOutput.includes(field.name);
}

export function getDirectPredecessorStepIds(targetId: string, edges: Edge[]): string[] {
  const ids = new Set<string>();
  for (const edge of edges) {
    if (edge.target !== targetId) continue;
    if (edge.source.startsWith("$steps.")) ids.add(edge.source);
    if (edge.source === INPUT_ID) {
      /* workflow-level input; no step outputs */
    }
  }
  return [...ids];
}

export function getDirectSuccessorStepIds(sourceId: string, edges: Edge[]): string[] {
  const ids = new Set<string>();
  for (const edge of edges) {
    if (edge.source !== sourceId) continue;
    if (edge.target.startsWith("$steps.")) ids.add(edge.target);
  }
  return [...ids];
}

/** All downstream step node ids reachable via outgoing edges. */
export function getDownstreamStepIds(sourceId: string, edges: Edge[]): string[] {
  const result = new Set<string>();
  const queue = getDirectSuccessorStepIds(sourceId, edges);
  while (queue.length) {
    const id = queue.shift()!;
    if (result.has(id)) continue;
    result.add(id);
    queue.push(...getDirectSuccessorStepIds(id, edges));
  }
  return [...result];
}

export function getBindingsForEdge(
  sourceId: string,
  targetId: string,
  nodes: Node<RFNodeData>[],
): PortBinding[] {
  const target = nodes.find((n) => n.id === targetId);
  const source = nodes.find((n) => n.id === sourceId);
  if (!target || !source || !isWorkflowStepNode(target) || !isWorkflowStepNode(source)) {
    return [];
  }

  const targetDef = getStepDefinition(target.data.blockType, target.data.label);
  const sourceDef = getStepDefinition(source.data.blockType, source.data.label);
  const inputs = (target.data.inputs ?? {}) as Record<string, string>;
  const bindings: PortBinding[] = [];

  for (const field of targetDef.fields) {
    if (!isPortBindableField(field)) continue;
    const existing = String(inputs[field.name] ?? "").trim();
    if (existing) continue;

    const matchingOutput = sourceDef.outputs.find((o) =>
      isOutputCompatibleWithField(o.name, field),
    );
    if (!matchingOutput) continue;

    bindings.push({
      fieldName: field.name,
      ref: formatStepOutputRef(sourceId, matchingOutput.name),
    });
  }

  return bindings;
}

export function applyBindingsToNode(
  node: Node<RFNodeData>,
  bindings: PortBinding[],
): Node<RFNodeData> {
  if (!bindings.length) return node;
  const inputs = { ...((node.data.inputs ?? {}) as Record<string, string>) };
  for (const b of bindings) {
    if (!String(inputs[b.fieldName] ?? "").trim()) {
      inputs[b.fieldName] = b.ref;
    }
  }
  return { ...node, data: { ...node.data, inputs } };
}

export function applyEdgePortBindings(
  sourceId: string,
  targetId: string,
  nodes: Node<RFNodeData>[],
): { nodes: Node<RFNodeData>[]; bindings: PortBinding[] } {
  const bindings = getBindingsForEdge(sourceId, targetId, nodes);
  if (!bindings.length) return { nodes, bindings };
  const nextNodes = nodes.map((n) =>
    n.id === targetId ? applyBindingsToNode(n, bindings) : n,
  );
  return { nodes: nextNodes, bindings };
}

export function validateStepAfterBind(
  node: Node<RFNodeData>,
  nodes: Node<RFNodeData>[],
  edges: Edge[],
): BindValidationResult {
  if (!isWorkflowStepNode(node)) return { ok: true, errors: [] };

  const def = getStepDefinition(node.data.blockType, node.data.label);
  const inputs = (node.data.inputs ?? {}) as Record<string, string>;
  const errors: string[] = [];
  const preds = getDirectPredecessorStepIds(node.id, edges);

  for (const field of def.fields) {
    if (field.kind === "model" && field.required) {
      if (!String(inputs[field.name] ?? "").trim()) {
        errors.push(`缺少必填字段：${field.label}`);
      }
      continue;
    }
    if (!isPortBindableField(field) || !("required" in field && field.required)) continue;

    const value = String(inputs[field.name] ?? "").trim();
    if (!value) {
      errors.push(`缺少必填输入：${field.label}`);
      continue;
    }

    if (value.startsWith("$inputs.")) continue;

    const parsed = parseStepOutputRef(value);
    if (!parsed) {
      errors.push(`字段 ${field.label} 的引用格式无效`);
      continue;
    }

    if (!preds.includes(parsed.sourceNodeId)) {
      errors.push(`字段 ${field.label} 必须引用直接上游步骤的输出`);
      continue;
    }

    const sourceNode = nodes.find((n) => n.id === parsed.sourceNodeId);
    if (!sourceNode || !isWorkflowStepNode(sourceNode)) {
      errors.push(`字段 ${field.label} 引用的上游步骤不存在`);
      continue;
    }

    const sourceDef = getStepDefinition(sourceNode.data.blockType, sourceNode.data.label);
    const hasOutput = sourceDef.outputs.some((o) => o.name === parsed.outputName);
    if (!hasOutput) {
      errors.push(`上游不存在输出端口：${parsed.outputName}`);
      continue;
    }

    if (!isOutputCompatibleWithField(parsed.outputName, field)) {
      errors.push(`输出 ${parsed.outputName} 与字段 ${field.label} 类型不匹配`);
    }
  }

  if (preds.length > 0) {
    const unboundRequired = def.fields.filter((f) => {
      if (!isPortBindableField(f) || !("required" in f && f.required)) return false;
      return !String(inputs[f.name] ?? "").trim();
    });
    for (const field of unboundRequired) {
      const canBind = preds.some((predId) => {
        const predNode = nodes.find((n) => n.id === predId);
        if (!predNode || !isWorkflowStepNode(predNode)) return false;
        const predDef = getStepDefinition(predNode.data.blockType, predNode.data.label);
        return predDef.outputs.some((o) => isOutputCompatibleWithField(o.name, field));
      });
      if (!canBind) {
        errors.push(`直接上游无与 ${field.label} 匹配的输出端口`);
      }
    }
  }

  return { ok: errors.length === 0, errors };
}

export function getOutputPortActivation(
  sourceNodeId: string,
  nodes: Node<RFNodeData>[],
  edges: Edge[],
): Record<string, "active" | "inactive"> {
  const source = nodes.find((n) => n.id === sourceNodeId);
  if (!source || !isWorkflowStepNode(source)) return {};

  const def = getStepDefinition(source.data.blockType, source.data.label);
  const downstreamIds = getDownstreamStepIds(sourceNodeId, edges);
  const activation: Record<string, "active" | "inactive"> = {};

  const feedsWorkflowOutput = edges.some(
    (e) => e.source === sourceNodeId && e.target === OUTPUT_ID,
  );

  for (const output of def.outputs) {
    const refPrefix = `${sourceNodeId}.${output.name}`;
    let active = feedsWorkflowOutput;
    if (!active) {
      for (const downId of downstreamIds) {
        const down = nodes.find((n) => n.id === downId);
        if (!down) continue;
        const inputs = (down.data.inputs ?? {}) as Record<string, string>;
        for (const value of Object.values(inputs)) {
          if (String(value).trim() === refPrefix) {
            active = true;
            break;
          }
        }
        if (active) break;
      }
    }
    activation[output.name] = active ? "active" : "inactive";
  }

  return activation;
}

/** Remove refs pointing at deleted step id from all nodes. */
export function clearRefsToStep(
  deletedStepId: string,
  nodes: Node<RFNodeData>[],
): Node<RFNodeData>[] {
  const prefix = `${deletedStepId}.`;
  return nodes.map((n) => {
    if (!isWorkflowStepNode(n)) return n;
    const inputs = { ...((n.data.inputs ?? {}) as Record<string, string>) };
    let changed = false;
    for (const [key, value] of Object.entries(inputs)) {
      if (String(value).trim().startsWith(prefix)) {
        inputs[key] = "";
        changed = true;
      }
    }
    return changed ? { ...n, data: { ...n.data, inputs } } : n;
  });
}

export function commitFlowWithEdgeBinding(
  nodes: Node<RFNodeData>[],
  edges: Edge[],
  connection: { source: string; target: string },
): {
  nodes: Node<RFNodeData>[];
  edges: Edge[];
  validationErrors: string[];
  boundCount: number;
} {
  let nextNodes = nodes;
  let boundCount = 0;

  if (
    connection.source.startsWith("$steps.") &&
    connection.target.startsWith("$steps.")
  ) {
    const result = applyEdgePortBindings(
      connection.source,
      connection.target,
      nextNodes,
    );
    nextNodes = result.nodes;
    boundCount = result.bindings.length;
  }

  const target = nextNodes.find((n) => n.id === connection.target);
  const validationErrors: string[] = [];
  if (target && isWorkflowStepNode(target)) {
    const v = validateStepAfterBind(target, nextNodes, edges);
    if (!v.ok) validationErrors.push(...v.errors);
  }

  return { nodes: nextNodes, edges, validationErrors, boundCount };
}
