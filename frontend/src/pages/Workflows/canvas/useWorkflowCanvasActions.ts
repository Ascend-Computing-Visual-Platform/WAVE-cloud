import { useContext } from "react";
import { WorkflowCanvasContext } from "./canvasContext";

export function useWorkflowCanvasActions() {
  const ctx = useContext(WorkflowCanvasContext);
  if (!ctx) {
    throw new Error("useWorkflowCanvasActions must be used within WorkflowCanvasProvider");
  }
  return ctx;
}
