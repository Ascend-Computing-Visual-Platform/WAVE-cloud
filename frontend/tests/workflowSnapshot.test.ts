import { describe, expect, it } from "vitest";
import {
  captureWorkflowSnapshot,
  isWorkflowSnapshotDirty,
  parseWorkflowSnapshot,
} from "@/lib/workflowSnapshot";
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
});
