import { ReactFlowProvider } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { TrainCanvasInner } from "./TrainCanvasInner";

export function TrainCanvas() {
  return (
    <ReactFlowProvider>
      <TrainCanvasInner />
    </ReactFlowProvider>
  );
}
