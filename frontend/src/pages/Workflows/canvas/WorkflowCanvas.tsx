import { memo, useMemo } from "react";
import {
  MiniMap as RFMiniMap,
  ReactFlowProvider,
  type MiniMapProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useWorkflowStore } from "@/stores/workflowStore";
import { WorkflowCanvasInner } from "./WorkflowCanvasInner";

/**
 * MiniMap that always stays visible.
 *
 * Re-renders only when the graph topology changes (nodes/edges added or
 * removed), not on every position tick during drag/pan.
 */
function PerformanceMiniMap(props: MiniMapProps) {
  // Structural subscriptions – re-render the minimap only when the graph
  // topology changes, not on every position tick.
  void useWorkflowStore((s) => s.nodes.length);
  void useWorkflowStore((s) => s.edges.length);

  return <RFMiniMap {...props} />;
}
const PerformanceMiniMapMemo = memo(PerformanceMiniMap);

export { PerformanceMiniMapMemo as ThrottledMiniMap };

export function WorkflowCanvas({
  workflowUrl,
  onOpenConfigure,
}: {
  workflowUrl: string;
  onOpenConfigure?: () => void;
}) {
  // Pre-compute MiniMap outside ReactFlow to avoid full ReactFlow re-render on state change
  const minimap = useMemo(
    () => <PerformanceMiniMapMemo position="bottom-right" className="mb-4! mr-4! rounded-lg!" />,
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
