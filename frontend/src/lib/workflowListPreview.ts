import type { Edge, Node } from "@xyflow/react";
import { EMPTY_ID, INPUT_ID, OUTPUT_ID } from "@/lib/workflowAdapter";
import type { WorkflowSpec } from "@/types/workspace";

const STEP_GAP = 121;

export function specToListPreviewFlow(spec: WorkflowSpec): {
  nodes: Node[];
  edges: Edge[];
} {
  const inputs = spec.inputs ?? [];
  const steps = spec.steps ?? [];
  const outputs = spec.outputs ?? [];
  const hasSteps = steps.length > 0;

  const nodes: Node[] = [
    {
      id: INPUT_ID,
      type: "previewInput",
      position: { x: 0, y: 0 },
      data: {
        imageCount: Math.max(inputs.length, 1),
        textCount: inputs.filter((i) => i.type !== "WorkflowImage").length,
      },
    },
  ];
  const edges: Edge[] = [];

  if (!hasSteps) {
    nodes.push({
      id: EMPTY_ID,
      type: "previewGetStarted",
      position: { x: 5, y: 127 },
      data: {},
    });
    edges.push(
      { id: "e-preview-in-gs", source: INPUT_ID, target: EMPTY_ID },
      { id: "e-preview-gs-out", source: EMPTY_ID, target: OUTPUT_ID },
    );
  } else {
    steps.forEach((step, i) => {
      const id = `step-${step.name || i}`;
      nodes.push({
        id,
        type: "previewStep",
        position: { x: 5, y: 127 + i * STEP_GAP },
        data: {
          label: step.name || step.type,
          blockType: step.type,
        },
      });
      const prev = i === 0 ? INPUT_ID : `step-${steps[i - 1]?.name || i - 1}`;
      edges.push({ id: `e-preview-${prev}-${id}`, source: prev, target: id });
    });
    const lastId = `step-${steps[steps.length - 1]?.name || steps.length - 1}`;
    edges.push({ id: "e-preview-last-out", source: lastId, target: OUTPUT_ID });
  }

  const lastMiddleY = hasSteps ? 127 + (steps.length - 1) * STEP_GAP : 127;
  nodes.push({
    id: OUTPUT_ID,
    type: "previewOutput",
    position: { x: 0, y: lastMiddleY + 167 },
    data: { outputCount: outputs.length },
  });

  return { nodes, edges };
}

export function summaryToPreviewSpec(workflow: {
  input_count: number;
  step_count: number;
  spec?: WorkflowSpec;
}): WorkflowSpec {
  if (workflow.spec) return workflow.spec;
  const inputs = Array.from({ length: Math.max(workflow.input_count, 1) }, (_, i) => ({
    type: "WorkflowImage",
    name: i === 0 ? "image" : `image_${i + 1}`,
  }));
  const steps = Array.from({ length: workflow.step_count }, (_, i) => ({
    type: "roboflow_core/object_detection@v1",
    name: `step_${i + 1}`,
    inputs: {},
  }));
  return { version: "1.0", inputs, steps, outputs: [] };
}
