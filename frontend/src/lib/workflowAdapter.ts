import type { Edge, Node } from "@xyflow/react";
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
