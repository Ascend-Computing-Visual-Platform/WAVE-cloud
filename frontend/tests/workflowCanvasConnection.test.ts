import { describe, expect, it } from "vitest";
import type { Connection, Edge, Node } from "@xyflow/react";
import type { RFNodeData } from "@/types/workflow";
import {
  addWorkflowBlockAt,
  addWorkflowBlockSplitEdge,
  createGhostEdgesForEdgeSplit,
  createGhostNode,
  createGhostNodeForEdgeSplit,
  createPendingEdge,
  flowMidpoint,
  ghostAnchorPosition,
  isGhostConnection,
  isTransientWorkflowEdge,
  isValidWorkflowCanvasConnection,
  removeWorkflowStep,
  selectSingleWorkflowNode,
  stripGhostFromFlow,
  GHOST_EDGE_ID,
  GHOST_EDGE_SPLIT_TAIL_ID,
  GHOST_NODE_ID,
} from "@/pages/Workflows/canvas/workflowCanvasConnection";

const INPUT_ID = "$inputs";
const OUTPUT_ID = "$outputs";
const EMPTY_ID = "$emptyPrompt";

function makeStepNode(id: string, data?: Partial<RFNodeData>): Node<RFNodeData> {
  const nodeData: RFNodeData = { label: id, blockType: "Detect", ...data };
  return {
    id: id.startsWith("$") ? id : `$steps.${id}`,
    type: "workflowStep",
    position: { x: 0, y: 0 },
    data: nodeData,
  };
}

function makeEdge(id: string, source: string, target: string): Edge {
  return { id, source, target };
}

describe("workflowCanvasConnection", () => {
  describe("isTransientWorkflowEdge", () => {
    it("returns true for ghost edge id", () => {
      expect(isTransientWorkflowEdge({ id: GHOST_EDGE_ID, source: "a", target: "b" })).toBe(true);
    });

    it("returns true for ghost split tail edge id", () => {
      expect(isTransientWorkflowEdge({ id: GHOST_EDGE_SPLIT_TAIL_ID, source: "a", target: "b" })).toBe(true);
    });

    it("returns true when source is ghost node", () => {
      expect(isTransientWorkflowEdge({ id: "e1", source: GHOST_NODE_ID, target: "b" })).toBe(true);
    });

    it("returns true when target is ghost node", () => {
      expect(isTransientWorkflowEdge({ id: "e1", source: "a", target: GHOST_NODE_ID })).toBe(true);
    });

    it("returns false for normal edges", () => {
      expect(isTransientWorkflowEdge({ id: "e1", source: "a", target: "b" })).toBe(false);
    });
  });

  describe("stripGhostFromFlow", () => {
    it("removes ghost node and related edges", () => {
      const nodes = [makeStepNode("s1"), { ...makeStepNode("ghost"), id: GHOST_NODE_ID, type: "connectionGhost" }];
      const edges = [makeEdge("e1", "$steps.s1", "$steps.s2"), makeEdge(GHOST_EDGE_ID, "$steps.s1", GHOST_NODE_ID)];
      const result = stripGhostFromFlow(nodes, edges);
      expect(result.nodes).toHaveLength(1);
      expect(result.nodes[0]!.id).toBe("$steps.s1");
      expect(result.edges).toHaveLength(1);
      expect(result.edges[0]!.id).toBe("e1");
    });

    it("returns same data when no ghost present", () => {
      const nodes = [makeStepNode("s1")];
      const edges = [makeEdge("e1", "s1", "s2")];
      const result = stripGhostFromFlow(nodes, edges);
      expect(result.nodes).toEqual(nodes);
      expect(result.edges).toEqual(edges);
    });
  });

  describe("selectSingleWorkflowNode", () => {
    it("selects only the specified node", () => {
      const nodes = [makeStepNode("s1"), makeStepNode("s2")];
      const result = selectSingleWorkflowNode(nodes, "$steps.s1");
      expect(result[0]!.selected).toBe(true);
      expect(result[1]!.selected).toBe(false);
    });
  });

  describe("ghostAnchorPosition", () => {
    it("offsets position by -140, -48", () => {
      expect(ghostAnchorPosition({ x: 300, y: 200 })).toEqual({ x: 160, y: 152 });
    });
  });

  describe("flowMidpoint", () => {
    it("calculates midpoint between two positions", () => {
      const result = flowMidpoint({ x: 0, y: 0 }, { x: 200, y: 200 });
      expect(result.x).toBe(100);
      expect(result.y).toBe(100);
    });
  });

  describe("createGhostNode", () => {
    it("creates a ghost node with pending source", () => {
      const source = { nodeId: "$steps.s1", handleId: "out" };
      const node = createGhostNode({ x: 100, y: 200 }, source);
      expect(node.id).toBe(GHOST_NODE_ID);
      expect(node.type).toBe("connectionGhost");
      expect(node.position).toEqual({ x: 100, y: 200 });
      expect(node.data.pendingSource).toEqual(source);
    });
  });

  describe("createPendingEdge", () => {
    it("creates a pending edge to ghost node", () => {
      const source = { nodeId: "$steps.s1", handleId: "out" };
      const edge = createPendingEdge(source);
      expect(edge.id).toBe(GHOST_EDGE_ID);
      expect(edge.source).toBe("$steps.s1");
      expect(edge.target).toBe(GHOST_NODE_ID);
    });
  });

  describe("createGhostEdgesForEdgeSplit", () => {
    it("creates two ghost edges for splitting", () => {
      const edge = makeEdge("e1", "$steps.s1", "$steps.s2");
      const edges = createGhostEdgesForEdgeSplit(edge);
      expect(edges).toHaveLength(2);
      expect(edges[0]!.id).toBe(GHOST_EDGE_ID);
      expect(edges[0]!.source).toBe("$steps.s1");
      expect(edges[0]!.target).toBe(GHOST_NODE_ID);
      expect(edges[1]!.id).toBe(GHOST_EDGE_SPLIT_TAIL_ID);
      expect(edges[1]!.source).toBe(GHOST_NODE_ID);
      expect(edges[1]!.target).toBe("$steps.s2");
    });
  });

  describe("isGhostConnection", () => {
    it("returns true when target is ghost", () => {
      expect(isGhostConnection({ source: "$steps.s1", target: GHOST_NODE_ID })).toBe(true);
    });

    it("returns true when source is ghost", () => {
      expect(isGhostConnection({ source: GHOST_NODE_ID, target: "$steps.s1" })).toBe(true);
    });

    it("returns false for normal connections", () => {
      expect(isGhostConnection({ source: "$steps.s1", target: "$steps.s2" })).toBe(false);
    });
  });

  describe("isValidWorkflowCanvasConnection", () => {
    it("allows ghost connections", () => {
      expect(isValidWorkflowCanvasConnection({ source: GHOST_NODE_ID, target: "$steps.s1" } as Connection)).toBe(true);
    });

    it("rejects direct input-to-output", () => {
      expect(isValidWorkflowCanvasConnection({ source: INPUT_ID, target: OUTPUT_ID } as Connection)).toBe(false);
    });

    it("allows normal step connections", () => {
      expect(isValidWorkflowCanvasConnection({ source: "s1", target: "s2" } as Connection)).toBe(true);
    });
  });

  describe("addWorkflowBlockAt", () => {
    it("adds a new step node and connects from source", () => {
      const emptyPrompt: Node<RFNodeData> = {
        id: EMPTY_ID,
        type: "emptyPrompt",
        position: { x: 0, y: 0 },
        data: { label: "", blockType: "prompt" },
      };
      const nodes = [makeStepNode("s1"), emptyPrompt];
      const edges: Edge[] = [];
      const result = addWorkflowBlockAt(nodes, edges, {
        type: "Detect",
        label: "Detect",
        position: { x: 100, y: 100 },
        connectFrom: "$steps.s1",
        newId: "$steps.s2",
      });
      expect(result).not.toBeNull();
      if (!result) return;
      expect(result.nodes.some((n) => n.id === "$steps.s2")).toBe(true);
      expect(result.edges.some((e) => e.source === "$steps.s1" && e.target === "$steps.s2")).toBe(true);
      expect(result.nodes.some((n) => n.id === EMPTY_ID)).toBe(false);
    });
  });

  describe("addWorkflowBlockSplitEdge", () => {
    it("splits an edge with a new step node", () => {
      const nodes = [makeStepNode("s1"), makeStepNode("s2")];
      const edges = [makeEdge("e1", "$steps.s1", "$steps.s2")];
      const result = addWorkflowBlockSplitEdge(nodes, edges, {
        endpoints: { source: "$steps.s1", target: "$steps.s2" },
        type: "Detect",
        label: "Detect",
        position: { x: 100, y: 100 },
        newId: "$steps.s3",
      });
      expect(result).not.toBeNull();
      expect(result!.nodes.some((n) => n.id === "$steps.s3")).toBe(true);
      expect(result!.edges.some((e) => e.source === "$steps.s1" && e.target === "$steps.s3")).toBe(true);
      expect(result!.edges.some((e) => e.source === "$steps.s3" && e.target === "$steps.s2")).toBe(true);
    });

    it("returns null when source equals target", () => {
      const result = addWorkflowBlockSplitEdge([], [], {
        endpoints: { source: "$steps.s1", target: "$steps.s1" },
        type: "Detect",
        label: "Detect",
        position: { x: 0, y: 0 },
        newId: "$steps.s2",
      });
      expect(result).toBeNull();
    });
  });

  describe("removeWorkflowStep", () => {
    it("removes a step node and its edges", () => {
      const nodes = [makeStepNode("s1"), makeStepNode("s2")];
      const edges = [makeEdge("e1", "$steps.s1", "$steps.s2")];
      const result = removeWorkflowStep(nodes, edges, "$steps.s1");
      expect(result.nodes.some((n) => n.id === "$steps.s1")).toBe(false);
      expect(result.edges.some((e) => e.source === "$steps.s1")).toBe(false);
    });

    it("adds empty prompt node when no steps remain", () => {
      const nodes = [makeStepNode("s1")];
      const edges: Edge[] = [];
      const result = removeWorkflowStep(nodes, edges, "$steps.s1");
      expect(result.nodes.some((n) => n.id === EMPTY_ID)).toBe(true);
    });
  });

  describe("createGhostNodeForEdgeSplit", () => {
    it("creates ghost node with pending target from edge", () => {
      const edge = makeEdge("e1", "$steps.s1", "$steps.s2");
      const node = createGhostNodeForEdgeSplit({ x: 50, y: 50 }, edge);
      expect(node.id).toBe(GHOST_NODE_ID);
      expect(node.data.pendingTarget).toEqual({ nodeId: "$steps.s2", handleId: null });
      expect(node.data.splitEdgeId).toBe("e1");
    });
  });
});
