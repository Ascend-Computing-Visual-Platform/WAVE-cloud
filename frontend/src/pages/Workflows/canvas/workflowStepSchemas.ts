import type { Node } from "@xyflow/react";
import { isWorkflowStepNode } from "@/lib/workflowAdapter";
import type { RFNodeData } from "@/types/workflow";
import "../blocks";
import {
  workflowRegistry,
  type StepDefinition,
  type StepField,
  type StepOutput,
} from "../registry";
import { isPortBindableField } from "./workflowBindableFields";

export type { StepDefinition, StepField, StepOutput };

export function getStepDefinition(blockType: string, label: string): StepDefinition {
  return workflowRegistry.getSchema(blockType, label);
}

/** Count required fields missing on workflow step nodes (for toolbar badge). */
export function countWorkflowStepIssues(nodes: Node<RFNodeData>[]): number {
  let count = 0;
  for (const n of nodes) {
    if (!isWorkflowStepNode(n)) continue;
    const def = getStepDefinition(n.data.blockType, n.data.label);
    const inputs = (n.data.inputs ?? {}) as Record<string, string>;
    for (const field of def.fields) {
      if (field.kind === "select" || !field.required) continue;
      const v = inputs[field.name];
      if (!String(v ?? "").trim()) count += 1;
    }
  }
  return count;
}

export function createStepNodeData(block: { type: string; label: string }): {
  label: string;
  blockType: string;
  stepName: string;
  category: string;
  inputs: Record<string, unknown>;
  outputs: Record<string, unknown>;
} {
  const def = getStepDefinition(block.type, block.label);
  const inputs: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(def.defaultInputs)) {
    const field = def.fields.find((f) => f.name === key);
    if (field && isPortBindableField(field)) {
      inputs[key] = "";
    } else {
      inputs[key] = value;
    }
  }
  return {
    label: def.stepName,
    blockType: block.type,
    stepName: def.stepName,
    category: def.category,
    inputs,
    outputs: Object.fromEntries(def.outputs.map((o) => [o.name, o.name])),
  };
}
