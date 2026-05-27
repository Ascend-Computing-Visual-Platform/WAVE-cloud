import { BaseEdge, getBezierPath, type ConnectionLineComponentProps } from "@xyflow/react";

/** 拖线过程中仅显示连线；占位块与 Add Block 在松手后由幽灵节点展示 */
export function WorkflowConnectionLine({
  fromX,
  fromY,
  toX,
  toY,
  fromPosition,
  toPosition,
}: ConnectionLineComponentProps) {
  const [path] = getBezierPath({
    sourceX: fromX,
    sourceY: fromY,
    targetX: toX,
    targetY: toY,
    sourcePosition: fromPosition,
    targetPosition: toPosition,
  });

  return (
    <BaseEdge
      path={path}
      style={{ stroke: "#9ca3af", strokeWidth: 2, strokeDasharray: "6 4" }}
    />
  );
}
