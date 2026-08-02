import { describe, expect, it } from "vitest";
import {
  flowToSpec,
  isWorkflowStepNode,
  specToFlow,
  workflowStepNodeId,
} from "@/lib/workflowAdapter";
import type { WorkflowSpec } from "@/types/workspace";

const minimalSpec: WorkflowSpec = {
  version: "1.0",
  inputs: [{ type: "WorkflowImage", name: "image" }],
  steps: [{ type: "Detect", name: "My Detect", inputs: {}, outputs: {} }],
  outputs: [],
};

describe("workflowAdapter", () => {
  it("workflowStepNodeId slugifies step name", () => {
    expect(workflowStepNodeId("My Detect", 0)).toBe("$steps.my-detect");
    expect(workflowStepNodeId("", 2)).toBe("$steps.2");
  });

  it("specToFlow creates input output and step nodes", () => {
    const { nodes, edges } = specToFlow(minimalSpec);
    expect(nodes.some((n) => n.type === "workflowInput")).toBe(true);
    expect(nodes.some((n) => n.type === "workflowOutput")).toBe(true);
    const steps = nodes.filter((n) => isWorkflowStepNode(n));
    expect(steps).toHaveLength(1);
    expect(edges.length).toBeGreaterThan(0);
  });

  it("flowToSpec extracts steps from canvas nodes", () => {
    const { nodes } = specToFlow(minimalSpec);
    const outputs = [{
      type: "WorkflowDetections",
      name: "result",
      selector: "$steps.my-detect.predictions",
    }];
    const spec = flowToSpec(nodes, minimalSpec.inputs, outputs);
    expect(spec.steps).toHaveLength(1);
    expect(spec.steps[0]?.name).toBe("My Detect");
    expect(spec.steps[0]?.type).toBe("Detect");
    expect(spec.outputs).toEqual(outputs);
  });

  it("specToFlow restores saved canvas positions and custom edge topology", () => {
    const saved: WorkflowSpec = {
      ...minimalSpec,
      metadata: {
        ui: {
          nodes: {
            $inputs: { x: 10, y: 20 },
            "$steps.my-detect": { x: 300, y: 200 },
            $outputs: { x: 620, y: 380 },
          },
          edges: [{
            id: "custom-output",
            source: "$steps.my-detect",
            target: "$outputs",
            sourceHandle: "predictions",
            targetHandle: "result",
          }],
          groups: [],
        },
      },
    };

    const { nodes, edges } = specToFlow(saved);

    expect(nodes.find((node) => node.id === "$inputs")?.position).toEqual({
      x: 10,
      y: 20,
    });
    expect(
      nodes.find((node) => node.id === "$steps.my-detect")?.position,
    ).toEqual({ x: 300, y: 200 });
    expect(edges).toEqual([{
      id: "custom-output",
      source: "$steps.my-detect",
      target: "$outputs",
      sourceHandle: "predictions",
      targetHandle: "result",
    }]);
  });

  it("respects an intentionally disconnected saved canvas", () => {
    const saved: WorkflowSpec = {
      ...minimalSpec,
      metadata: {
        ui: {
          edges: [],
        },
      },
    };

    expect(specToFlow(saved).edges).toEqual([]);
  });

  it("derives parallel canvas branches from step selectors", () => {
    const branched: WorkflowSpec = {
      version: "1.0",
      inputs: [{ type: "WorkflowImage", name: "image" }],
      steps: [
        {
          type: "Detect",
          name: "detect",
          inputs: { image: "$inputs.image" },
        },
        {
          type: "Boxes",
          name: "boxes",
          inputs: { predictions: "$steps.detect.predictions" },
        },
        {
          type: "Labels",
          name: "labels",
          inputs: { predictions: "$steps.detect.predictions" },
        },
      ],
      outputs: [
        { type: "WorkflowImage", name: "boxes", selector: "$steps.boxes.image" },
        { type: "WorkflowImage", name: "labels", selector: "$steps.labels.image" },
      ],
    };

    const { edges } = specToFlow(branched);
    const pairs = edges.map((edge) => `${edge.source}->${edge.target}`);

    expect(pairs).toContain("$inputs->$steps.detect");
    expect(pairs).toContain("$steps.detect->$steps.boxes");
    expect(pairs).toContain("$steps.detect->$steps.labels");
    expect(pairs).not.toContain("$steps.boxes->$steps.labels");
    expect(pairs).toContain("$steps.boxes->$outputs");
    expect(pairs).toContain("$steps.labels->$outputs");
  });
});
