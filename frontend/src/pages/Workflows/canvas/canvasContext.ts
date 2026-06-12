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
  /** 打开与画布 Workflow JSON 同款的可拖拽只读悬浮窗 */
  openJsonInspector: (value: string, title: string) => void;
  closeJsonInspector: () => void;
};

export const WorkflowCanvasContext = createContext<WorkflowCanvasActions | null>(null);
