import { memo, useMemo } from "react";
import { MiniMap as RFMiniMap, ReactFlowProvider, type MiniMapProps } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useWorkflowStore } from "@/stores/workflowStore";
import { WorkflowCanvasInner } from "./WorkflowCanvasInner";

/** Throttled MiniMap — only re-renders on structural changes (node/edge count),
 *  not on every position update frame. The built-in MiniMap subscribes to the
 *  full xyflow store which changes every drag frame, causing 60fps re-renders. */
function ThrottledMiniMapInner(props: MiniMapProps) {
  // Re-render only when the graph structure changes, not positions
  void useWorkflowStore((s) => s.nodes.length);
  void useWorkflowStore((s) => s.edges.length);
  return <RFMiniMap {...props} />;
}
const ThrottledMiniMap = memo(ThrottledMiniMapInner);

export { ThrottledMiniMap };

export function WorkflowCanvas({
  workflowUrl,
  onOpenConfigure,
}: {
  workflowUrl: string;
  onOpenConfigure?: () => void;
}) {
  // Pre-compute MiniMap outside ReactFlow to avoid full ReactFlow re-render on state change
  const minimap = useMemo(
    () => <ThrottledMiniMap position="bottom-right" className="mb-4! mr-4! rounded-lg!" />,
    [],
  );

  return (
    <ReactFlowProvider>
      <WorkflowCanvasInner
        workflowUrl={workflowUrl}
        onOpenConfigure={onOpenConfigure}
        minimap={minimap}
      />
    </ReactFlowProvider>
  );
}
