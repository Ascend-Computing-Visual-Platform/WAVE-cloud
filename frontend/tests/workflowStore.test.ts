import { describe, expect, it } from "vitest";
import { isWorkflowSnapshotDirty } from "@/lib/workflowSnapshot";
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

  it("applies an Agent draft without replacing the saved baseline", () => {
    const saved: WorkflowSpec = {
      version: "1.0",
      inputs: [{ type: "WorkflowImage", name: "image" }],
      steps: [],
      outputs: [],
    };
    const draft: WorkflowSpec = {
      ...saved,
      steps: [
        {
          type: "roboflow_core/object_detection@v1",
          name: "detect",
          inputs: { image: "$inputs.image" },
        },
      ],
      metadata: { generated_by: "wave-agent", draft: true },
    };

    useWorkflowStore.getState().setWorkflow(saved);
    const baseline = useWorkflowStore.getState().savedSnapshot;
    useWorkflowStore.getState().applyWorkflowDraft(draft);

    expect(useWorkflowStore.getState().savedSnapshot).toBe(baseline);
    expect(useWorkflowStore.getState().workflow).toEqual(draft);
    const state = useWorkflowStore.getState();
    expect(
      isWorkflowSnapshotDirty(
        state.savedSnapshot,
        state.workflow,
        state.nodes,
        state.edges,
      ),
    ).toBe(true);
  });
});
