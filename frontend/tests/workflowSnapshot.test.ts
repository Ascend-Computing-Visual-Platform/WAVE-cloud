import { describe, expect, it } from "vitest";
import {
  captureWorkflowSnapshot,
  isWorkflowSnapshotDirty,
  parseWorkflowSnapshot,
} from "@/lib/workflowSnapshot";
import type { Edge, Node } from "@xyflow/react";
import type { RFNodeData } from "@/types/workflow";
import type { WorkflowSpec } from "@/types/workspace";

const workflow: WorkflowSpec = {
  version: "1.0",
  inputs: [{ type: "WorkflowImage", name: "image" }],
  steps: [{ type: "Detect", name: "detect", inputs: {}, outputs: {} }],
  outputs: [],
};

describe("workflowSnapshot", () => {
  it("capture and parse round-trip", () => {
    const snapshot = captureWorkflowSnapshot(workflow, [], []);
    const parsed = parseWorkflowSnapshot(snapshot);
    expect(parsed.workflow).toEqual(workflow);
    expect(parsed.nodes).toEqual([]);
    expect(parsed.edges).toEqual([]);
  });

  it("isWorkflowSnapshotDirty detects changes", () => {
    const snapshot = captureWorkflowSnapshot(workflow, [], []);
    expect(isWorkflowSnapshotDirty(null, workflow, [], [])).toBe(false);
    expect(isWorkflowSnapshotDirty(snapshot, workflow, [], [])).toBe(false);
    const changed: WorkflowSpec = {
      ...workflow,
      steps: [{ type: "Classify", name: "cls", inputs: {}, outputs: {} }],
    };
    expect(isWorkflowSnapshotDirty(snapshot, changed, [], [])).toBe(true);
  });

  it("ignores transient canvas selection and measurement state", () => {
    const nodes: Node<RFNodeData>[] = [{
      id: "detect",
      type: "workflowStep",
      position: { x: 10, y: 20 },
      data: { label: "detect", blockType: "Detect" },
    }];
    const edges: Edge[] = [{
      id: "edge",
      source: "$inputs",
      target: "detect",
    }];
    const snapshot = captureWorkflowSnapshot(workflow, nodes, edges);
    const transientNodes = [{
      ...nodes[0]!,
      selected: true,
      dragging: false,
      measured: { width: 240, height: 112 },
    }];
    const transientEdges = [{ ...edges[0]!, selected: true }];

    expect(
      isWorkflowSnapshotDirty(
        snapshot,
        workflow,
        transientNodes,
        transientEdges,
      ),
    ).toBe(false);
  });
});
