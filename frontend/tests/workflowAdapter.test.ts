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
    const spec = flowToSpec(nodes);
    expect(spec.steps).toHaveLength(1);
    expect(spec.steps[0]?.name).toBe("My Detect");
    expect(spec.steps[0]?.type).toBe("Detect");
  });
});
