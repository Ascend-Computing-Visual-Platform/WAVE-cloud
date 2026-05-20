import type { Edge, Node } from "@xyflow/react";
<<<<<<< Updated upstream
import type { RFNodeData } from "@/types/workflow";
import type { WorkflowSpec } from "@/types/workspace";

const INPUT_ID = "$inputs";
const OUTPUT_ID = "$outputs";
const EMPTY_ID = "$emptyPrompt";

export function specToFlow(spec: WorkflowSpec): { nodes: Node<RFNodeData>[]; edges: Edge[] } {
  const nodes: Node<RFNodeData>[] = [
    {
      id: INPUT_ID,
      type: "workflowInput",
      position: { x: 0, y: -250 },
      data: { label: "Inputs", blockType: "workflowInput", inputs: {} },
    },
    {
      id: OUTPUT_ID,
      type: "workflowOutput",
      position: { x: 0, y: 500 },
      data: { label: "Outputs", blockType: "workflowOutput", outputs: {} },
    },
  ];
  const edges: Edge[] = [];
  const hasSteps = (spec.steps?.length ?? 0) > 0;
  if (!hasSteps) {
    nodes.push({
      id: EMPTY_ID,
      type: "emptyPrompt",
      position: { x: -148, y: 225 },
      data: { label: "", blockType: "prompt" },
    });
  } else {
    spec.steps.forEach((step, i) => {
      const id = `step-${step.name || i}`;
      nodes.push({
        id,
        type: "workflow",
        position: { x: -100 + i * 220, y: 80 },
        data: {
          label: step.name || step.type,
          blockType: step.type,
          inputs: step.inputs,
          outputs: step.outputs,
        },
      });
      const prev = i === 0 ? INPUT_ID : `step-${spec.steps[i - 1]?.name || i - 1}`;
      edges.push({ id: `e-${prev}-${id}`, source: prev, target: id });
    });
    const last = `step-${spec.steps[spec.steps.length - 1]?.name || spec.steps.length - 1}`;
    edges.push({ id: `e-${last}-out`, source: last, target: OUTPUT_ID });
  }
  return { nodes, edges };
}

export function flowToSpec(nodes: Node<RFNodeData>[], _edges: Edge[]): WorkflowSpec {
  const stepNodes = nodes.filter(
    (n) => n.type === "workflow" && n.id !== INPUT_ID && n.id !== OUTPUT_ID,
  );
  const steps = stepNodes.map((n) => ({
    type: n.data.blockType,
    name: n.data.label,
    inputs: n.data.inputs,
    outputs: n.data.outputs,
  }));
  return {
    version: "1.0",
    inputs: [{ type: "WorkflowImage", name: "image" }],
    steps,
    outputs: [],
  };
}

export { INPUT_ID, OUTPUT_ID, EMPTY_ID };
=======
import type { RFNodeData, WorkflowDefinition } from "@/types/workflow";

const STEP_SPACING_X = 220;
const STEP_SPACING_Y = 80;

export function workflowDefinitionToFlow(def: WorkflowDefinition): {
  nodes: Node<RFNodeData>[];
  edges: Edge[];
} {
  const nodes: Node<RFNodeData>[] = [];
  const edges: Edge[] = [];

  def.inputs.forEach((inp, i) => {
    nodes.push({
      id: `input-${inp.name}`,
      position: { x: 0, y: i * STEP_SPACING_Y },
      data: { label: inp.name, type: inp.type, config: { default_value: inp.default_value } },
      type: "workflow",
    });
  });

  def.steps.forEach((step, i) => {
    const id = `step-${step.name}`;
    nodes.push({
      id,
      position: { x: STEP_SPACING_X * (i + 1), y: 40 },
      data: {
        label: step.name,
        type: step.type,
        config: { ...step },
      },
      type: "workflow",
    });
    if (i > 0) {
      const prev = def.steps[i - 1];
      edges.push({
        id: `e-${prev.name}-${step.name}`,
        source: `step-${prev.name}`,
        target: id,
      });
    } else if (def.inputs[0]) {
      edges.push({
        id: `e-in-${step.name}`,
        source: `input-${def.inputs[0].name}`,
        target: id,
      });
    }
  });

  def.outputs.forEach((out, i) => {
    const id = `output-${out.name}`;
    nodes.push({
      id,
      position: { x: STEP_SPACING_X * (def.steps.length + 1), y: i * STEP_SPACING_Y },
      data: { label: out.name, type: out.type, config: { selector: out.selector } },
      type: "workflow",
    });
    const lastStep = def.steps[def.steps.length - 1];
    if (lastStep) {
      edges.push({
        id: `e-out-${out.name}`,
        source: `step-${lastStep.name}`,
        target: id,
      });
    }
  });

  return { nodes, edges };
}

export function flowToWorkflowDefinition(
  nodes: Node<RFNodeData>[],
  edges: Edge[],
): WorkflowDefinition {
  const inputs = nodes
    .filter((n) => n.id.startsWith("input-"))
    .map((n) => ({
      type: n.data.type,
      name: n.data.label,
      default_value: n.data.config.default_value,
    }));

  const steps = nodes
    .filter((n) => n.id.startsWith("step-"))
    .map((n) => ({
      type: n.data.type,
      name: n.data.label,
      ...n.data.config,
    }));

  const outputs = nodes
    .filter((n) => n.id.startsWith("output-"))
    .map((n) => ({
      type: n.data.type || "JsonField",
      name: n.data.label,
      selector: String(n.data.config.selector ?? ""),
    }));

  void edges;
  return {
    version: "1.0",
    inputs: inputs.length ? inputs : [{ type: "WorkflowImage", name: "image" }],
    steps,
    outputs,
  };
}
>>>>>>> Stashed changes
