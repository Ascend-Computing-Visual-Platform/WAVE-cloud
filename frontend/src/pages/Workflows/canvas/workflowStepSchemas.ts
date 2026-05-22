import type { Node } from "@xyflow/react";
import { isWorkflowStepNode } from "@/lib/workflowAdapter";
import type { RFNodeData } from "@/types/workflow";
import type { WorkflowBlockItem } from "./workflowBlockCatalog";

export type StepField =
  | {
      kind: "image_ref";
      name: string;
      label: string;
      required?: boolean;
      hint?: string;
      icon?: string;
    }
  | {
      kind: "model";
      name: string;
      label: string;
      required?: boolean;
      hint?: string;
    }
  | {
      kind: "select";
      name: string;
      label: string;
      hint?: string;
      options: { value: string; label: string }[];
    };

export type StepDefinition = {
  stepName: string;
  category: string;
  icon: string;
  fields: StepField[];
  outputs: { name: string; label: string; icon: string }[];
  defaultInputs: Record<string, unknown>;
};

const MODEL_FIELDS: StepField[] = [
  {
    kind: "image_ref",
    name: "images",
    label: "Image",
    required: true,
    hint: "The image to infer on.",
    icon: "far fa-image",
  },
  {
    kind: "model",
    name: "model_id",
    label: "Model",
    required: true,
    hint: "Roboflow model identifier.",
  },
  {
    kind: "select",
    name: "confidence_mode",
    label: "Confidence Mode",
    hint: "How confidence thresholds are determined.",
    options: [
      { value: "best", label: "Best (Recommended)" },
      { value: "custom", label: "Custom" },
    ],
  },
];

const MODEL_OUTPUTS = [
  { name: "inference_id", label: "inference_id", icon: "far fa-id-badge" },
  { name: "predictions", label: "predictions", icon: "far fa-object-intersect" },
  { name: "model_id", label: "model_id", icon: "far fa-chart-network" },
];

const DEFINITIONS: Record<string, StepDefinition> = {
  "roboflow_core/object_detection@v1": {
    stepName: "model",
    category: "Object Detection Model",
    icon: "far fa-chart-network",
    fields: MODEL_FIELDS,
    outputs: MODEL_OUTPUTS,
    defaultInputs: {
      images: "$inputs.image",
      model_id: "",
      confidence_mode: "best",
    },
  },
  "roboflow_core/instance_segmentation@v1": {
    stepName: "instance_segmentation",
    category: "Instance Segmentation Model",
    icon: "far fa-chart-network",
    fields: MODEL_FIELDS,
    outputs: [
      ...MODEL_OUTPUTS,
      { name: "masks", label: "masks", icon: "far fa-object-intersect" },
    ],
    defaultInputs: {
      images: "$inputs.image",
      model_id: "",
      confidence_mode: "best",
    },
  },
  "roboflow_core/classification@v1": {
    stepName: "classifier",
    category: "Classification Model",
    icon: "far fa-chart-network",
    fields: MODEL_FIELDS,
    outputs: MODEL_OUTPUTS,
    defaultInputs: {
      images: "$inputs.image",
      model_id: "",
      confidence_mode: "best",
    },
  },
  "roboflow_core/filter@v1": {
    stepName: "filter",
    category: "Filter",
    icon: "far fa-filter",
    fields: [
      {
        kind: "image_ref",
        name: "predictions",
        label: "Predictions",
        required: true,
        hint: "Predictions to filter.",
        icon: "far fa-object-intersect",
      },
    ],
    outputs: [{ name: "predictions", label: "predictions", icon: "far fa-object-intersect" }],
    defaultInputs: { predictions: "" },
  },
};

function fallbackDefinition(_blockType: string, label: string): StepDefinition {
  const stepName = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 32) || "step";
  return {
    stepName,
    category: label,
    icon: "far fa-cube",
    fields: [],
    outputs: [],
    defaultInputs: {},
  };
}

export function getStepDefinition(blockType: string, label: string): StepDefinition {
  return DEFINITIONS[blockType] ?? fallbackDefinition(blockType, label);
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

export function createStepNodeData(block: WorkflowBlockItem): {
  label: string;
  blockType: string;
  stepName: string;
  category: string;
  inputs: Record<string, unknown>;
  outputs: Record<string, unknown>;
} {
  const def = getStepDefinition(block.type, block.label);
  return {
    label: def.stepName,
    blockType: block.type,
    stepName: def.stepName,
    category: def.category,
    inputs: { ...def.defaultInputs },
    outputs: Object.fromEntries(def.outputs.map((o) => [o.name, o.name])),
  };
}
