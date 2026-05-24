import { useCallback, useState, type MouseEvent } from "react";
import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  type Edge,
  type EdgeProps,
} from "@xyflow/react";

import { useWorkflowStore } from "@/stores/workflowStore";
import { GHOST_EDGE_ID, stripGhostFromFlow } from "../workflowCanvasConnection";
import { useWorkflowCanvasActions } from "../useWorkflowCanvasActions";

function edgeBundleLabel(edgeId: string, edges: Edge[]): string {
  const edge = edges.find((e) => e.id === edgeId);
  if (!edge) return "1";
  const siblings = edges.filter(
    (e) =>
      e.id !== GHOST_EDGE_ID &&
      e.source === edge.source &&
      e.target === edge.target,
  );
  const index = siblings.findIndex((e) => e.id === edgeId);
  return String(Math.max(1, index + 1));
}

export function WorkflowEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style,
  markerEnd,
  selected,
}: EdgeProps) {
  const [hovered, setHovered] = useState(false);
  const edges = useWorkflowStore((s) => s.edges);
  const nodes = useWorkflowStore((s) => s.nodes);
  const syncFromFlow = useWorkflowStore((s) => s.syncFromFlow);
  const { insertBlockOnEdge } = useWorkflowCanvasActions();

  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
  });

  const showControls = (hovered || selected) && id !== GHOST_EDGE_ID;
  const bundle = edgeBundleLabel(id, edges);

  const handleDelete = useCallback(
    (e: MouseEvent) => {
      e.stopPropagation();
      const stripped = stripGhostFromFlow(nodes, edges);
      const nextEdges = stripped.edges.filter((edge) => edge.id !== id);
      syncFromFlow(stripped.nodes, nextEdges);
    },
    [id, nodes, edges, syncFromFlow],
  );

  const handleInsert = useCallback(
    (e: MouseEvent) => {
      e.stopPropagation();
      insertBlockOnEdge(id);
    },
    [id, insertBlockOnEdge],
  );

  if (id === GHOST_EDGE_ID) {
    return (
      <BaseEdge
        id={id}
        path={edgePath}
        style={style}
        markerEnd={markerEnd}
        interactionWidth={16}
      />
    );
  }

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        style={{
          ...style,
          strokeWidth: hovered || selected ? 2.5 : 2,
          stroke: "var(--border)",
        }}
        markerEnd={markerEnd}
        interactionWidth={24}
      />
      <path
        d={edgePath}
        fill="none"
        stroke="transparent"
        strokeWidth={24}
        className="react-flow__edge-interaction"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      />
      <EdgeLabelRenderer>
        <div
          className="nodrag nopan pointer-events-none absolute"
          style={{
            transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
          }}
        >
          <div
            className="relative -m-4 flex items-center gap-1 p-4 transition-opacity duration-200"
            style={{ opacity: showControls ? 1 : 0 }}
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
          >
            <div className="pointer-events-auto flex items-center gap-1">
              <button
                type="button"
                className="group flex h-5 w-5 items-center justify-center rounded-full border border-primary bg-primary shadow-none transition-colors hover:bg-[var(--primary-interactive-hover)]"
                aria-label="在连线上插入块"
                title="插入块"
                onClick={handleInsert}
              >
                <i className="fas fa-plus text-[10px] text-primary-foreground" />
              </button>
              <button
                type="button"
                className="group flex h-5 w-5 items-center justify-center rounded-full border border-destructive bg-destructive shadow-none transition-colors hover:bg-[var(--destructive-interactive-hover)]"
                aria-label="删除连线"
                title="删除连线"
                onClick={handleDelete}
              >
                <i className="fas fa-times text-[10px] text-destructive-foreground" />
              </button>
              <div
                className="flex h-4 min-w-[16px] items-center justify-center rounded-full border border-border bg-card px-1 text-[9px] leading-none text-destructive shadow-none"
                title={`连线 ${bundle}`}
              >
                {bundle}
              </div>
            </div>
          </div>
        </div>
      </EdgeLabelRenderer>
    </>
  );
}
