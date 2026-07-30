import { describe, expect, it } from "vitest";
import type { Edge, Node } from "@xyflow/react";
import { GHOST_NODE_ID } from "@/lib/workflowAdapter";
import type { RFNodeData } from "@/types/workflow";
import { layoutWorkflowNodes } from "@/pages/Workflows/canvas/workflowCanvasLayout";

function node(
  id: string,
  type = "workflowStep",
): Node<RFNodeData> {
  return {
    id,
    type,
    position: { x: 999, y: 999 },
    width: 200,
    height: 100,
    data: { label: id, blockType: type },
  };
}

describe("layoutWorkflowNodes", () => {
  it("lays out a branched workflow by graph rank from top to bottom", () => {
    const nodes = [
      node("$inputs", "workflowInput"),
      node("a"),
      node("b"),
      node("$outputs", "workflowOutput"),
    ];
    const edges: Edge[] = [
      { id: "in-a", source: "$inputs", target: "a" },
      { id: "in-b", source: "$inputs", target: "b" },
      { id: "a-out", source: "a", target: "$outputs" },
      { id: "b-out", source: "b", target: "$outputs" },
    ];

    const layout = layoutWorkflowNodes(nodes, edges);
    const input = layout.find((item) => item.id === "$inputs")!;
    const a = layout.find((item) => item.id === "a")!;
    const b = layout.find((item) => item.id === "b")!;
    const output = layout.find((item) => item.id === "$outputs")!;

    expect(input.position.y).toBeLessThan(a.position.y);
    expect(a.position.y).toBe(b.position.y);
    expect(a.position.x).not.toBe(b.position.x);
    expect(output.position.y).toBeGreaterThan(a.position.y);
  });

  it("does not move a temporary connection ghost", () => {
    const ghost = node(GHOST_NODE_ID, "connectionGhost");
    const layout = layoutWorkflowNodes(
      [node("$inputs", "workflowInput"), ghost],
      [],
    );

    expect(layout.find((item) => item.id === GHOST_NODE_ID)?.position).toEqual({
      x: 999,
      y: 999,
    });
  });
});
