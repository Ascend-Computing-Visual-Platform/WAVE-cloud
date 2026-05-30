import type { Connection, Edge, Node, XYPosition } from "@xyflow/react";
import { EMPTY_ID, GHOST_NODE_ID, INPUT_ID, OUTPUT_ID, isWorkflowStepNode } from "@/lib/workflowAdapter";
import { createStepNodeData } from "./workflowStepSchemas";
import type { PendingConnectionSource, RFNodeData } from "@/types/workflow";

export { GHOST_NODE_ID };
export type { PendingConnectionSource };
export const GHOST_EDGE_ID = "e-pending-connection";

export function stripGhostFromFlow(
  nodes: Node<RFNodeData>[],
  edges: Edge[],
): { nodes: Node<RFNodeData>[]; edges: Edge[] } {
  return {
    nodes: nodes.filter((n) => n.id !== GHOST_NODE_ID),
    edges: edges.filter(
      (e) =>
        e.id !== GHOST_EDGE_ID &&
        e.source !== GHOST_NODE_ID &&
        e.target !== GHOST_NODE_ID,
    ),
  };
}

export function selectSingleWorkflowNode(
  nodes: Node<RFNodeData>[],
  nodeId: string,
): Node<RFNodeData>[] {
  return nodes.map((node) => ({
    ...node,
    selected: node.id === nodeId,
  }));
}

export function ghostAnchorPosition(flowPoint: XYPosition): XYPosition {
  return { x: flowPoint.x - 140, y: flowPoint.y - 48 };
}

export function createGhostNode(
  position: XYPosition,
  source: PendingConnectionSource,
): Node<RFNodeData> {
  return {
    id: GHOST_NODE_ID,
    type: "connectionGhost",
    position,
    data: {
      label: "",
      blockType: "ghost",
      pendingSource: source,
    },
    draggable: true,
    selectable: false,
    connectable: false,
    dragHandle: ".ghost-node-drag-handle",
  };
}

export function createPendingEdge(source: PendingConnectionSource): Edge {
  return {
    id: GHOST_EDGE_ID,
    source: source.nodeId,
    target: GHOST_NODE_ID,
    sourceHandle: source.handleId ?? undefined,
    reconnectable: "target",
    animated: true,
    style: { stroke: "#9ca3af", strokeDasharray: "6 4" },
  };
}

export function flowMidpoint(
  a: XYPosition,
  b: XYPosition,
  nodeWidth = 200,
  nodeHeight = 120,
): XYPosition {
  return {
    x: (a.x + b.x + nodeWidth) / 2 - nodeWidth / 2,
    y: (a.y + b.y + nodeHeight) / 2 - nodeHeight / 2,
  };
}

export function addWorkflowBlockSplitEdge(
  nodes: Node<RFNodeData>[],
  edges: Edge[],
  {
    edgeId,
    type,
    label,
    position,
    newId,
  }: {
    edgeId: string;
    type: string;
    label: string;
    position: XYPosition;
    newId: string;
  },
): { nodes: Node<RFNodeData>[]; edges: Edge[] } | null {
  const edge = edges.find((e) => e.id === edgeId);
  if (!edge || edge.id === GHOST_EDGE_ID) return null;

  const { nodes: baseNodes, edges: baseEdges } = stripGhostFromFlow(nodes, edges);
  const without = baseEdges.filter((e) => e.id !== edgeId);
  const nextNodes = baseNodes.filter((n) => n.id !== EMPTY_ID);
  nextNodes.push({
    id: newId,
    type: "workflowStep",
    position,
    data: createStepNodeData({ type, label }),
  });
  without.push(
    {
      id: `e-${edge.source}-${newId}`,
      source: edge.source,
      target: newId,
      sourceHandle: edge.sourceHandle,
    },
    {
      id: `e-${newId}-${edge.target}`,
      source: newId,
      target: edge.target,
      targetHandle: edge.targetHandle,
    },
  );
  return { nodes: nextNodes, edges: without };
}

export function createGhostNodeForEdgeSplit(
  position: XYPosition,
  edge: Edge,
): Node<RFNodeData> {
  const node = createGhostNode(position, {
    nodeId: edge.source,
    handleId: edge.sourceHandle ?? null,
  });
  return {
    ...node,
    data: {
      ...node.data,
      pendingTarget: {
        nodeId: edge.target,
        handleId: edge.targetHandle ?? null,
      },
      splitEdgeId: edge.id,
    },
  };
}

export function addWorkflowBlockAt(
  nodes: Node<RFNodeData>[],
  edges: Edge[],
  {
    type,
    label,
    position,
    connectFrom,
    newId,
    outputId,
  }: {
    type: string;
    label: string;
    position: XYPosition;
    connectFrom: string;
    newId: string;
    outputId: string;
  },
): { nodes: Node<RFNodeData>[]; edges: Edge[] } {
  const { nodes: baseNodes, edges: baseEdges } = stripGhostFromFlow(nodes, edges);
  const nextNodes = baseNodes.filter((n) => n.id !== EMPTY_ID);
  nextNodes.push({
    id: newId,
    type: "workflowStep",
    position,
    data: createStepNodeData({ type, label }),
  });

  const nextEdges = baseEdges.filter(
    (e) => !(e.target === GHOST_NODE_ID || e.source === GHOST_NODE_ID),
  );
  nextEdges.push({
    id: `e-${connectFrom}-${newId}`,
    source: connectFrom,
    target: newId,
  });

  const stepCount = nextNodes.filter((n) => isWorkflowStepNode(n)).length;
  if (stepCount === 1) {
    nextEdges.push({
      id: `e-${newId}-out`,
      source: newId,
      target: outputId,
    });
  }

  return { nodes: nextNodes, edges: nextEdges };
}

export function isGhostConnection(
  connection: Pick<Connection, "source" | "target">,
): boolean {
  return (
    connection.target === GHOST_NODE_ID || connection.source === GHOST_NODE_ID
  );
}

export function isValidWorkflowCanvasConnection(connection: Connection | Edge): boolean {
  if (isGhostConnection(connection)) return true;
  if (connection.target === GHOST_NODE_ID || connection.source === GHOST_NODE_ID) {
    return false;
  }
  if (connection.source === INPUT_ID && connection.target === OUTPUT_ID) {
    return false;
  }
  return true;
}

/** 删除步骤后若无剩余 step，恢复 emptyPrompt 占位节点。 */
export function removeWorkflowStep(
  nodes: Node<RFNodeData>[],
  edges: Edge[],
  stepId: string,
): { nodes: Node<RFNodeData>[]; edges: Edge[] } {
  const stripped = stripGhostFromFlow(
    nodes.filter((n) => n.id !== stepId),
    edges.filter((e) => e.source !== stepId && e.target !== stepId),
  );
  const hasSteps = stripped.nodes.some((n) => isWorkflowStepNode(n));
  if (hasSteps || stripped.nodes.some((n) => n.id === EMPTY_ID)) {
    return stripped;
  }
  return {
    nodes: [
      ...stripped.nodes,
      {
        id: EMPTY_ID,
        type: "emptyPrompt",
        position: { x: -148, y: 225 },
        data: { label: "", blockType: "prompt" },
      },
    ],
    edges: stripped.edges,
  };
}
