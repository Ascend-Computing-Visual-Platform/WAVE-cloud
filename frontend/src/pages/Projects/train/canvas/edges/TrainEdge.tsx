import { memo } from "react";
import { BaseEdge, getStraightPath, type EdgeProps } from "@xyflow/react";

/**
 * Simple straight edge for training architecture connections.
 */
function TrainEdgeComponent({
  id: _id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  selected,
}: EdgeProps) {
  const [edgePath] = getStraightPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
  });

  return (
    <BaseEdge
      path={edgePath}
      style={{
        stroke: selected ? "var(--primary)" : "var(--border)",
        strokeWidth: selected ? 2.5 : 2,
        strokeDasharray: selected ? undefined : "6 4",
      }}
    />
  );
}

export const TrainEdge = memo(TrainEdgeComponent);
