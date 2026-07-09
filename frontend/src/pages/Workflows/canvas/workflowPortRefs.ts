import type { Edge, Node } from "@xyflow/react";
import type { RFNodeData } from "@/types/workflow";
import type { WorkflowSpec } from "@/types/workspace";
import { isPortBindableField } from "./workflowBindableFields";
import {
  formatStepOutputRef,
  getDirectPredecessorStepIds,
  getOutputPortActivation,
  isOutputCompatibleWithField,
} from "./workflowPortBinding";
import { getStepDefinition } from "./workflowStepSchemas";

export type WorkflowPortRefItem = {
  ref: string;
  label: string;
  icon: string;
  kind: "workflow_input" | "upstream_output";
  sourceNodeId?: string;
  outputName?: string;
};

const INPUT_TYPE_ICONS: Record<string, string> = {
  WorkflowImage: "far fa-image",
  WorkflowVideo: "far fa-video",
  WorkflowText: "far fa-font",
};

export function getWorkflowInputRefs(spec: WorkflowSpec): WorkflowPortRefItem[] {
  return (spec.inputs ?? []).map((input) => ({
    ref: `$inputs.${input.name}`,
    label: input.name,
    icon: INPUT_TYPE_ICONS[input.type] ?? "far fa-plug",
    kind: "workflow_input",
  }));
}

/** Outputs from immediate upstream steps only (one hop on edges). */
export function getUpstreamOutputRefs(
  nodeId: string,
  nodes: Node<RFNodeData>[],
  edges: Edge[],
  targetBlockType: string,
  targetLabel: string,
): WorkflowPortRefItem[] {
  const targetDef = getStepDefinition(targetBlockType, targetLabel);
  const predecessorIds = getDirectPredecessorStepIds(nodeId, edges);
  const items: WorkflowPortRefItem[] = [];

  for (const upstreamId of predecessorIds) {
    const node = nodes.find((n) => n.id === upstreamId);
    if (!node) continue;
    const def = getStepDefinition(node.data.blockType, node.data.label);
    for (const output of def.outputs) {
      const compatible = targetDef.fields.some(
        (f) => isPortBindableField(f) && isOutputCompatibleWithField(output.name, f),
      );
      if (!compatible) continue;

      items.push({
        ref: formatStepOutputRef(upstreamId, output.name),
        label: `${node.data.stepName ?? node.data.label ?? upstreamId}.${output.label}`,
        icon: output.icon,
        kind: "upstream_output",
        sourceNodeId: upstreamId,
        outputName: output.name,
      });
    }
  }

  return items;
}

export function getDraggableInputRefs(
  nodeId: string,
  blockType: string,
  label: string,
  spec: WorkflowSpec,
  nodes: Node<RFNodeData>[],
  edges: Edge[],
): WorkflowPortRefItem[] {
  const workflowInputs = getWorkflowInputRefs(spec);
  const upstream = getUpstreamOutputRefs(nodeId, nodes, edges, blockType, label);
  const seen = new Set<string>();
  const merged: WorkflowPortRefItem[] = [];
  for (const item of [...workflowInputs, ...upstream]) {
    if (seen.has(item.ref)) continue;
    seen.add(item.ref);
    merged.push(item);
  }
  return merged;
}

export type StepOutputPortItem = WorkflowPortRefItem & {
  activation: "active" | "inactive";
};

export function getStepOutputPortRefs(
  nodeId: string,
  blockType: string,
  label: string,
  nodes: Node<RFNodeData>[],
  edges: Edge[],
): StepOutputPortItem[] {
  const def = getStepDefinition(blockType, label);
  const activation = getOutputPortActivation(nodeId, nodes, edges);

  return def.outputs.map((o) => ({
    ref: formatStepOutputRef(nodeId, o.name),
    label: o.label,
    icon: o.icon,
    kind: "upstream_output" as const,
    sourceNodeId: nodeId,
    outputName: o.name,
    activation: activation[o.name] ?? "inactive",
  }));
}
