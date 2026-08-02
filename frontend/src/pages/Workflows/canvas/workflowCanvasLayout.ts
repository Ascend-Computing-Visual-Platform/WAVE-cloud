import type { Edge, Node } from "@xyflow/react";
import { GHOST_NODE_ID } from "@/lib/workflowAdapter";
import type { RFNodeData } from "@/types/workflow";

const HORIZONTAL_GAP = 72;
const VERTICAL_GAP = 88;

const DEFAULT_NODE_SIZE: Record<string, { width: number; height: number }> = {
  workflowInput: { width: 260, height: 180 },
  workflowOutput: { width: 260, height: 360 },
  trainingPipeline: { width: 320, height: 240 },
  emptyPrompt: { width: 320, height: 160 },
  workflow: { width: 240, height: 112 },
  workflowStep: { width: 240, height: 112 },
};

function getNodeSize(node: Node<RFNodeData>) {
  const fallback = DEFAULT_NODE_SIZE[node.type ?? "workflowStep"]
    ?? DEFAULT_NODE_SIZE.workflowStep!;
  return {
    width: node.measured?.width ?? node.width ?? fallback.width,
    height: node.measured?.height ?? node.height ?? fallback.height,
  };
}

function buildRankedLayers(
  nodes: Node<RFNodeData>[],
  edges: Edge[],
): Node<RFNodeData>[][] {
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const sourceOrder = new Map(nodes.map((node, index) => [node.id, index]));
  const incoming = new Map(nodes.map((node) => [node.id, 0]));
  const outgoing = new Map<string, string[]>(
    nodes.map((node) => [node.id, []]),
  );

  for (const edge of edges) {
    if (!nodeById.has(edge.source) || !nodeById.has(edge.target)) continue;
    outgoing.get(edge.source)!.push(edge.target);
    incoming.set(edge.target, (incoming.get(edge.target) ?? 0) + 1);
  }

  const rank = new Map(nodes.map((node) => [node.id, 0]));
  const queue = nodes
    .filter((node) => incoming.get(node.id) === 0)
    .sort((a, b) => sourceOrder.get(a.id)! - sourceOrder.get(b.id)!);
  const processed = new Set<string>();

  while (queue.length) {
    const node = queue.shift()!;
    if (processed.has(node.id)) continue;
    processed.add(node.id);
    const nextRank = (rank.get(node.id) ?? 0) + 1;
    for (const targetId of outgoing.get(node.id) ?? []) {
      rank.set(targetId, Math.max(rank.get(targetId) ?? 0, nextRank));
      incoming.set(targetId, (incoming.get(targetId) ?? 1) - 1);
      if (incoming.get(targetId) === 0) {
        queue.push(nodeById.get(targetId)!);
        queue.sort(
          (a, b) => sourceOrder.get(a.id)! - sourceOrder.get(b.id)!,
        );
      }
    }
  }

  // Cyclic or disconnected leftovers still get deterministic, non-overlapping rows.
  let fallbackRank = Math.max(0, ...rank.values());
  for (const node of nodes) {
    if (processed.has(node.id)) continue;
    fallbackRank += 1;
    rank.set(node.id, fallbackRank);
  }

  const layers = new Map<number, Node<RFNodeData>[]>();
  for (const node of nodes) {
    const nodeRank = rank.get(node.id) ?? 0;
    const layer = layers.get(nodeRank) ?? [];
    layer.push(node);
    layers.set(nodeRank, layer);
  }

  return [...layers.entries()]
    .sort(([a], [b]) => a - b)
    .map(([, layer]) =>
      layer.sort((a, b) => sourceOrder.get(a.id)! - sourceOrder.get(b.id)!),
    );
}

/**
 * Arrange the workflow from top to bottom, matching the nodes' top/bottom ports.
 * Branches sharing the same graph rank are centered on the same row.
 */
export function layoutWorkflowNodes(
  nodes: Node<RFNodeData>[],
  edges: Edge[],
): Node<RFNodeData>[] {
  const layoutNodes = nodes.filter((node) => node.id !== GHOST_NODE_ID);
  if (!layoutNodes.length) return nodes;

  const layers = buildRankedLayers(layoutNodes, edges);
  const positions = new Map<string, { x: number; y: number }>();
  let y = 0;

  for (const layer of layers) {
    const sizes = layer.map(getNodeSize);
    const layerWidth = sizes.reduce(
      (total, size, index) =>
        total + size.width + (index > 0 ? HORIZONTAL_GAP : 0),
      0,
    );
    const layerHeight = Math.max(...sizes.map((size) => size.height));
    let x = -layerWidth / 2;

    layer.forEach((node, index) => {
      const size = sizes[index]!;
      positions.set(node.id, {
        x,
        y: y + (layerHeight - size.height) / 2,
      });
      x += size.width + HORIZONTAL_GAP;
    });
    y += layerHeight + VERTICAL_GAP;
  }

  return nodes.map((node) => {
    const position = positions.get(node.id);
    return position ? { ...node, position } : node;
  });
}
