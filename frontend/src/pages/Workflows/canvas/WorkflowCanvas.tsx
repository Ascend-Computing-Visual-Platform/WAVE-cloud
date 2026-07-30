import { ReactFlowProvider } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { WorkflowCanvasInner } from "./WorkflowCanvasInner";

export function WorkflowCanvas({
  workflowUrl,
  onOpenConfigure,
}: {
  workflowUrl: string;
  onOpenConfigure?: () => void;
}) {
  return (
    <ReactFlowProvider>
      <WorkflowCanvasInner
        workflowUrl={workflowUrl}
        onOpenConfigure={onOpenConfigure}
      />
    </ReactFlowProvider>
  );
}
