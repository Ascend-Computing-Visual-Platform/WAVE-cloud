import type { Edge, Node } from "@xyflow/react";
import { describe, expect, it, vi } from "vitest";
import {
  EMPTY_ID,
  GHOST_NODE_ID,
  INPUT_ID,
  OUTPUT_ID,
  specToFlow,
  workflowStepNodeId,
} from "@/lib/workflowAdapter";
import {
  applyWorkflowEditorDocument,
  formatWorkflowEditorJson,
  parseWorkflowEditorJson,
  validateWorkflowEditorDocument,
  workflowToEditorDocument,
  type WorkflowEditorDocument,
} from "@/lib/workflowEditorJson";
import type { RFNodeData } from "@/types/workflow";

type SyncFromFlowArgs = [Node<RFNodeData>[], Edge[]];

function syncFromFlowArgs(mock: ReturnType<typeof vi.fn>): SyncFromFlowArgs {
  return mock.mock.calls[0] as SyncFromFlowArgs;
}

const validDoc: WorkflowEditorDocument = {
  version: "1.0",
  inputs: [{ type: "WorkflowImage", name: "image" }],
  steps: [{ type: "Detect", name: "detect", inputs: {}, outputs: {} }],
  outputs: [],
};

describe("workflowEditorJson", () => {
  it("format and parse round-trip", () => {
    const text = formatWorkflowEditorJson(validDoc);
    const parsed = parseWorkflowEditorJson(text);
    expect(parsed.version).toBe("1.0");
    expect(parsed.steps).toHaveLength(1);
  });

  it("parseWorkflowEditorJson rejects invalid json", () => {
    expect(() => parseWorkflowEditorJson("{")).toThrow();
    expect(() => parseWorkflowEditorJson("[]")).toThrow(/对象/);
  });

  it("validateWorkflowEditorDocument returns errors for bad shape", () => {
    expect(validateWorkflowEditorDocument(validDoc)).toBeNull();
    expect(
      validateWorkflowEditorDocument({ ...validDoc, steps: [{ type: "", name: "x" }] }),
    ).toMatch(/type/);
    expect(validateWorkflowEditorDocument({ ...validDoc, version: 1 } as never)).toMatch(
      /version/,
    );
    expect(
      validateWorkflowEditorDocument({ ...validDoc, steps: [{ type: "X", name: "" }] }),
    ).toMatch(/name/);
    expect(validateWorkflowEditorDocument({ ...validDoc, inputs: "bad" } as never)).toMatch(
      /inputs/,
    );
    expect(
      validateWorkflowEditorDocument({ ...validDoc, steps: [null as never] }),
    ).toMatch(/必须是对象/);
    expect(
      validateWorkflowEditorDocument({ ...validDoc, outputs: [["x"] as never] }),
    ).toMatch(/必须是对象/);
  });

  it("workflowToEditorDocument embeds node positions and edge handles", () => {
    const { nodes, edges } = specToFlow(validDoc);
    const withHandle = {
      ...edges[0],
      sourceHandle: "out",
      targetHandle: "in",
    };
    const doc = workflowToEditorDocument(validDoc, nodes, [withHandle as Edge, ...edges.slice(1)]);
    const stepId = workflowStepNodeId("detect", 0);
    expect(doc.metadata?.ui?.nodes?.[INPUT_ID]).toEqual({ x: 0, y: -250 });
    expect(doc.metadata?.ui?.nodes?.[stepId]).toBeDefined();
    expect(doc.metadata?.ui?.edges?.[0]).toMatchObject({
      sourceHandle: "out",
      targetHandle: "in",
    });
    expect(doc.metadata?.ui?.groups).toEqual([]);
  });

  it("workflowToEditorDocument excludes a temporary connection ghost", () => {
    const { nodes } = specToFlow(validDoc);
    const ghost: Node<RFNodeData> = {
      id: GHOST_NODE_ID,
      type: "connectionGhost",
      position: { x: 100, y: 200 },
      data: { label: "", blockType: "connectionGhost" },
    };
    const doc = workflowToEditorDocument(
      validDoc,
      [...nodes, ghost],
      [{
        id: "ghost-edge",
        source: INPUT_ID,
        target: GHOST_NODE_ID,
      }],
    );

    expect(doc.metadata?.ui?.nodes?.[GHOST_NODE_ID]).toBeUndefined();
    expect(doc.metadata?.ui?.edges).toEqual([]);
  });

  it("applyWorkflowEditorDocument without metadata uses specToFlow defaults", () => {
    const setWorkflow = vi.fn();
    const syncFromFlow = vi.fn();
    applyWorkflowEditorDocument(validDoc, setWorkflow, syncFromFlow);
    expect(setWorkflow).toHaveBeenCalledWith(validDoc);
    expect(syncFromFlow).toHaveBeenCalledOnce();
    const [nodes, flowEdges] = syncFromFlowArgs(syncFromFlow);
    expect(nodes.length).toBeGreaterThan(0);
    expect(flowEdges.length).toBeGreaterThan(0);
  });

  it("applyWorkflowEditorDocument with ui nodes and edges rebuilds canvas", () => {
    const stepId = workflowStepNodeId("detect", 0);
    const doc: WorkflowEditorDocument = {
      ...validDoc,
      metadata: {
        ui: {
          nodes: {
            [INPUT_ID]: { x: 11, y: 12 },
            [OUTPUT_ID]: { x: 13, y: 14 },
            [stepId]: { x: 100, y: 200 },
          },
          edges: [{ id: "e-custom", source: INPUT_ID, target: stepId }],
        },
      },
    };
    const setWorkflow = vi.fn();
    const syncFromFlow = vi.fn();
    applyWorkflowEditorDocument(doc, setWorkflow, syncFromFlow);
    expect(syncFromFlow).toHaveBeenCalledOnce();
    const [nodes, edges] = syncFromFlowArgs(syncFromFlow);
    const stepNode = nodes.find((n) => n.id === stepId);
    expect(stepNode?.position).toEqual({ x: 100, y: 200 });
    expect(edges[0]).toMatchObject({ id: "e-custom", source: INPUT_ID, target: stepId });
  });

  it("applyWorkflowEditorDocument merges ui node positions onto base flow", () => {
    const stepId = workflowStepNodeId("detect", 0);
    const doc: WorkflowEditorDocument = {
      ...validDoc,
      metadata: {
        ui: {
          nodes: {
            [stepId]: { x: 42, y: 43 },
          },
        },
      },
    };
    const syncFromFlow = vi.fn();
    applyWorkflowEditorDocument(doc, vi.fn(), syncFromFlow);
    const [nodes] = syncFromFlowArgs(syncFromFlow);
    const moved = nodes.find((n) => n.id === stepId);
    expect(moved?.position).toEqual({ x: 42, y: 43 });
  });

  it("applyWorkflowEditorDocument uses custom ui edges without full ui rebuild", () => {
    const stepId = workflowStepNodeId("detect", 0);
    const doc: WorkflowEditorDocument = {
      ...validDoc,
      metadata: {
        ui: {
          nodes: { [stepId]: { x: 0, y: 0 } },
          edges: [
            {
              id: "e-only",
              source: stepId,
              target: OUTPUT_ID,
              sourceHandle: null,
              targetHandle: null,
            },
          ],
        },
      },
    };
    const syncFromFlow = vi.fn();
    applyWorkflowEditorDocument(doc, vi.fn(), syncFromFlow);
    const [, edges] = syncFromFlowArgs(syncFromFlow);
    expect(edges).toEqual([
      expect.objectContaining({ id: "e-only", source: stepId, target: OUTPUT_ID }),
    ]);
  });

  it("applyWorkflowEditorDocument handles empty steps with empty prompt ui node", () => {
    const emptySpec: WorkflowEditorDocument = {
      version: "1.0",
      inputs: [],
      steps: [],
      outputs: [],
      metadata: {
        ui: {
          nodes: {
            [INPUT_ID]: { x: 0, y: 0 },
            [OUTPUT_ID]: { x: 0, y: 100 },
            [EMPTY_ID]: { x: 50, y: 50 },
          },
          edges: [{ id: "e-in-empty", source: INPUT_ID, target: EMPTY_ID }],
        },
      },
    };
    const syncFromFlow = vi.fn();
    applyWorkflowEditorDocument(emptySpec, vi.fn(), syncFromFlow);
    const [nodes] = syncFromFlowArgs(syncFromFlow);
    const emptyNode = nodes.find((n) => n.id === EMPTY_ID);
    expect(emptyNode?.position).toEqual({ x: 50, y: 50 });
  });

  it("applyWorkflowEditorDocument applies ui edges when only edges metadata exists", () => {
    const stepId = workflowStepNodeId("detect", 0);
    const doc: WorkflowEditorDocument = {
      ...validDoc,
      metadata: {
        ui: {
          edges: [
            {
              id: "e-meta-only",
              source: stepId,
              target: OUTPUT_ID,
            },
          ],
        },
      },
    };
    const syncFromFlow = vi.fn();
    applyWorkflowEditorDocument(doc, vi.fn(), syncFromFlow);
    const [, edges] = syncFromFlowArgs(syncFromFlow);
    expect(edges[0]).toMatchObject({ id: "e-meta-only" });
  });

  it("buildNodesFromUi falls back to step index when id does not match canonical", () => {
    const aliasId = "$steps.custom-alias";
    const doc: WorkflowEditorDocument = {
      ...validDoc,
      metadata: {
        ui: {
          nodes: {
            [INPUT_ID]: { x: 0, y: 0 },
            [OUTPUT_ID]: { x: 0, y: 100 },
            [aliasId]: { x: 77, y: 88 },
          },
          edges: [{ id: "e-alias", source: INPUT_ID, target: aliasId }],
        },
      },
    };
    const syncFromFlow = vi.fn();
    applyWorkflowEditorDocument(doc, vi.fn(), syncFromFlow);
    const [nodes] = syncFromFlowArgs(syncFromFlow);
    expect(nodes.find((n) => n.id === aliasId)?.position).toEqual({ x: 77, y: 88 });
  });

  it("applyWorkflowEditorDocument normalizes non-array spec fields", () => {
    const doc = {
      version: undefined,
      inputs: "not-array",
      steps: null,
      outputs: undefined,
    } as unknown as WorkflowEditorDocument;
    const setWorkflow = vi.fn();
    applyWorkflowEditorDocument(doc, setWorkflow, vi.fn());
    expect(setWorkflow).toHaveBeenCalledWith({
      version: "1.0",
      inputs: [],
      steps: [],
      outputs: [],
    });
  });
});
