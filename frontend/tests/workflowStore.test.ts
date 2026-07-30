import { describe, expect, it } from "vitest";
import { useWorkflowStore } from "@/stores/workflowStore";
import type { WorkflowSpec } from "@/types/workspace";

describe("workflowStore canvas synchronization", () => {
  it("keeps workflow outputs unchanged for position-only edits", () => {
    const workflow: WorkflowSpec = {
      version: "1.0",
      inputs: [{ type: "WorkflowImage", name: "image" }],
      steps: [{
        type: "Detect",
        name: "detect",
        inputs: {},
        outputs: { predictions: "WorkflowDetections" },
      }],
      outputs: [{
        name: "result",
        type: "WorkflowDetections",
        selector: "$steps.detect.predictions",
      }],
    };
    useWorkflowStore.getState().setWorkflow(workflow);
    const { nodes, edges } = useWorkflowStore.getState();
    const movedNodes = nodes.map((node) => ({
      ...node,
      position: {
        x: node.position.x + 100,
        y: node.position.y + 50,
      },
    }));

    useWorkflowStore.getState().syncFromFlow(movedNodes, edges);

    expect(useWorkflowStore.getState().workflow.outputs).toEqual(
      workflow.outputs,
    );
  });
});
