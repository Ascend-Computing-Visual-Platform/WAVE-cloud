import { memo, useCallback, useState, type MouseEvent } from "react";
import { useTranslation } from "react-i18next";
import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  type Edge,
  type EdgeProps,
} from "@xyflow/react";

import { cn } from "@/lib/utils";
import { useWorkflowStore } from "@/stores/workflowStore";
import { isTransientWorkflowEdge, stripGhostFromFlow } from "../workflowCanvasConnection";
import { useWorkflowCanvasActions } from "../useWorkflowCanvasActions";

function edgeBundleLabel(edgeId: string, edges: Edge[]): string {
  const edge = edges.find((e) => e.id === edgeId);
  if (!edge) return "1";
  const siblings = edges.filter(
    (e) =>
      !isTransientWorkflowEdge(e) &&
      e.source === edge.source &&
      e.target === edge.target,
  );
  const index = siblings.findIndex((e) => e.id === edgeId);
  return String(Math.max(1, index + 1));
}

function WorkflowEdgeInner({
  id,
  source,
  target,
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
  const { t } = useTranslation("workflows");
  const [hovered, setHovered] = useState(false);
  // Use getState() for non-reactive reads — edges/nodes only needed on user action, not during drag
  const { insertBlockOnEdge } = useWorkflowCanvasActions();

  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
  });

  const hideEdgeControls = isTransientWorkflowEdge({ id, source, target });
  const showControls = (hovered || selected) && !hideEdgeControls;
  // bundle label is only visible on hover, read lazily
  const bundle = showControls ? edgeBundleLabel(id, useWorkflowStore.getState().edges) : "1";

  const stopEdgeControlEvent = useCallback((e: MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
  }, []);

  const handleDelete = useCallback(
    (e: MouseEvent) => {
      stopEdgeControlEvent(e);
      const { nodes, edges, syncFromFlow } = useWorkflowStore.getState();
      const stripped = stripGhostFromFlow(nodes, edges);
      const nextEdges = stripped.edges.filter((edge) => edge.id !== id);
      syncFromFlow(stripped.nodes, nextEdges);
    },
    [id, stopEdgeControlEvent],
  );

  const handleInsert = useCallback(
    (e: MouseEvent) => {
      stopEdgeControlEvent(e);
      insertBlockOnEdge(id);
    },
    [id, insertBlockOnEdge, stopEdgeControlEvent],
  );

  if (hideEdgeControls) {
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
      {showControls ? (
        <EdgeLabelRenderer>
          <div
            className="nodrag nopan pointer-events-none absolute z-10"
            style={{
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
            }}
          >
            <div
              className={cn(
                "relative -m-4 flex items-center gap-1 p-4 transition-opacity duration-200",
                "pointer-events-auto",
              )}
              onMouseEnter={() => setHovered(true)}
              onMouseLeave={() => setHovered(false)}
            >
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  className="group flex h-5 w-5 items-center justify-center rounded-full border border-primary bg-primary shadow-none transition-colors hover:bg-[var(--primary-interactive-hover)]"
                  aria-label={t("tips.insertBlockAria")}
                  title={t("tips.insertBlockOnEdge")}
                  onMouseDown={stopEdgeControlEvent}
                  onClick={handleInsert}
                >
                  <i className="fas fa-plus text-[10px] text-primary-foreground" />
                </button>
                <button
                  type="button"
                  className="group flex h-5 w-5 items-center justify-center rounded-full border border-destructive bg-destructive shadow-none transition-colors hover:bg-[var(--destructive-interactive-hover)]"
                  aria-label={t("tips.deleteConnectionAria")}
                  title={t("tips.deleteConnection")}
                  onMouseDown={stopEdgeControlEvent}
                  onClick={handleDelete}
                >
                  <i className="fas fa-times text-[10px] text-destructive-foreground" />
                </button>
                <div
                  className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--surface-container)] px-1 text-[9px] leading-none text-destructive shadow-none"
                  title={t("tips.edgeBundle", { bundle })}
                >
                  {bundle}
                </div>
              </div>
            </div>
          </div>
        </EdgeLabelRenderer>
      ) : null}
    </>
  );
}

export const WorkflowEdge = memo(WorkflowEdgeInner);
