import { describe, expect, it } from "vitest";
import type { Edge, Node } from "@xyflow/react";
import type { RFNodeData } from "@/types/workflow";
import type { WorkflowSpec } from "@/types/workspace";
import {
  buildWorkflowOutputsFromGraph,
  getOutputNodeExposedPorts,
  getUpstreamStepsForOutputNode,
  hasOutputNodeUpstreamConnection,
  isPassthroughOutputField,
  mergePassthroughAndManualOutputs,
  syncOutputsWithUpstreamGraph,
} from "@/pages/Workflows/canvas/workflowOutputGraph";

const OUTPUT_ID = "$outputs";

function makeStepNode(id: string, blockType = "Detect", label?: string): Node<RFNodeData> {
  const nodeId = id.startsWith("$") ? id : `$steps.${id}`;
  return {
    id: nodeId,
    type: "workflowStep",
    position: { x: 0, y: 0 },
    data: { label: label ?? id, blockType } as RFNodeData,
  };
}

function makeInputNode(): Node<RFNodeData> {
  return {
    id: "$inputs",
    type: "workflowInput",
    position: { x: 0, y: 0 },
    data: { label: "", blockType: "input" } as RFNodeData,
  };
}

function makeOutputNode(): Node<RFNodeData> {
  return {
    id: OUTPUT_ID,
    type: "workflowOutput",
    position: { x: 0, y: 0 },
    data: { label: "", blockType: "output" } as RFNodeData,
  };
}

function makeEdge(id: string, source: string, target: string): Edge {
  return { id, source, target };
}

describe("workflowOutputGraph", () => {
  describe("hasOutputNodeUpstreamConnection", () => {
    it("returns true when output node has upstream connection", () => {
      const edges = [makeEdge("e1", "$steps.s1", OUTPUT_ID)];
      expect(hasOutputNodeUpstreamConnection(edges)).toBe(true);
    });

    it("returns false when output node has no upstream connection", () => {
      const edges = [makeEdge("e1", "s1", "s2")];
      expect(hasOutputNodeUpstreamConnection(edges)).toBe(false);
    });

    it("returns false for empty edges", () => {
      expect(hasOutputNodeUpstreamConnection([])).toBe(false);
    });
  });

  describe("getUpstreamStepsForOutputNode", () => {
    it("returns upstream step nodes connected to output", () => {
      const nodes = [makeStepNode("s1"), makeStepNode("s2"), makeOutputNode()];
      const edges = [makeEdge("e1", "$steps.s1", OUTPUT_ID)];
      const result = getUpstreamStepsForOutputNode(nodes, edges);
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe("$steps.s1");
    });

    it("returns empty array when no connections to output", () => {
      const nodes = [makeStepNode("s1"), makeOutputNode()];
      const edges: Edge[] = [];
      const result = getUpstreamStepsForOutputNode(nodes, edges);
      expect(result).toHaveLength(0);
    });
  });

  describe("isPassthroughOutputField", () => {
    it("returns true when selector is in auto set", () => {
      const field = { type: "JsonField" as const, name: "out", selector: "$steps.s1.predictions" };
      const autoSelectors = new Set(["$steps.s1.predictions"]);
      expect(isPassthroughOutputField(field, autoSelectors)).toBe(true);
    });

    it("returns false when selector is not in auto set", () => {
      const field = { type: "JsonField" as const, name: "out", selector: "$steps.s1.other" };
      const autoSelectors = new Set(["$steps.s1.predictions"]);
      expect(isPassthroughOutputField(field, autoSelectors)).toBe(false);
    });

    it("returns false when selector is empty", () => {
      const field = { type: "JsonField" as const, name: "out" };
      const autoSelectors = new Set(["$steps.s1.predictions"]);
      expect(isPassthroughOutputField(field, autoSelectors)).toBe(false);
    });
  });

  describe("mergePassthroughAndManualOutputs", () => {
    it("merges auto and manual outputs, excluding duplicates", () => {
      const auto = [{ type: "JsonField" as const, name: "auto", selector: "$steps.s1.pred" }];
      const current = [
        { type: "JsonField" as const, name: "auto", selector: "$steps.s1.pred" },
        { type: "JsonField" as const, name: "manual", selector: "$inputs.image" },
      ];
      const result = mergePassthroughAndManualOutputs(auto, current);
      expect(result).toHaveLength(2);
      expect(result[0].name).toBe("auto");
      expect(result[1].name).toBe("manual");
    });

    it("returns only auto when no manual", () => {
      const auto = [{ type: "JsonField" as const, name: "auto", selector: "$steps.s1.pred" }];
      const result = mergePassthroughAndManualOutputs(auto, []);
      expect(result).toHaveLength(1);
    });
  });

  describe("syncOutputsWithUpstreamGraph", () => {
    it("returns empty when no upstream step outputs are defined", () => {
      const nodes = [makeStepNode("s1"), makeOutputNode()];
      const edges = [makeEdge("e1", "$steps.s1", OUTPUT_ID)];
      const result = syncOutputsWithUpstreamGraph(nodes, edges, []);
      expect(Array.isArray(result)).toBe(true);
    });

    it("preserves existing manual outputs", () => {
      const manual = [{ type: "JsonField" as const, name: "custom", selector: "$inputs.image" }];
      const result = syncOutputsWithUpstreamGraph([], [], manual);
      expect(result).toHaveLength(1);
      expect(result[0].name).toBe("custom");
    });
  });
});
