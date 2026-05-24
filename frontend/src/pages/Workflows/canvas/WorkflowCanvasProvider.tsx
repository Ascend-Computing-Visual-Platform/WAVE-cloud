import type { ReactNode } from "react";
import { WorkflowCanvasContext, type WorkflowCanvasActions } from "./canvasContext";

export function WorkflowCanvasProvider({
  value,
  children,
}: {
  value: WorkflowCanvasActions;
  children: ReactNode;
}) {
  return (
    <WorkflowCanvasContext.Provider value={value}>
      {children}
    </WorkflowCanvasContext.Provider>
  );
}
