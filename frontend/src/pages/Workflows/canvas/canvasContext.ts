import { createContext } from "react";
import type { WorkflowBlockItem } from "./workflowBlockCatalog";

export type WorkflowCanvasActions = {
  addBlockFromPicker: (
    block: WorkflowBlockItem,
    anchor?: { x: number; y: number },
  ) => void;
  dismissGhost: () => void;
  deleteWorkflowStep: (stepId: string) => void;
  insertBlockOnEdge: (edgeId: string) => void;
};

export const WorkflowCanvasContext = createContext<WorkflowCanvasActions | null>(null);
