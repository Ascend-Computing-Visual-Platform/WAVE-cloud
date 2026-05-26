import { ConnectionGhostNode } from "./nodes/ConnectionGhostNode";
import { EmptyPromptNode } from "./nodes/EmptyPromptNode";
import { WorkflowEdge } from "./edges/WorkflowEdge";
import { WorkflowInputNode } from "./nodes/WorkflowInputNode";
import { WorkflowOutputNode } from "./nodes/WorkflowOutputNode";
import { WorkflowStepNode } from "./nodes/WorkflowStepNode";

export const workflowCanvasNodeTypes = {
  workflow: WorkflowStepNode,
  workflowStep: WorkflowStepNode,
  workflowInput: WorkflowInputNode,
  workflowOutput: WorkflowOutputNode,
  emptyPrompt: EmptyPromptNode,
  connectionGhost: ConnectionGhostNode,
};

export const workflowCanvasEdgeTypes = {
  workflow: WorkflowEdge,
};

export const WORKFLOW_CANVAS_PALETTE = [
  { type: "roboflow_core/object_detection@v1", label: "Object Detection" },
  { type: "roboflow_core/filter@v1", label: "Filter" },
] as const;
