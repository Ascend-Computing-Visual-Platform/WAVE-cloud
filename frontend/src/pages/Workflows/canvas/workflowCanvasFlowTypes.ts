import { ConnectionGhostNode } from "./nodes/ConnectionGhostNode";
import { EmptyPromptNode } from "./nodes/EmptyPromptNode";
import { WorkflowInputNode } from "./nodes/WorkflowInputNode";
import { WorkflowOutputNode } from "./nodes/WorkflowOutputNode";
import { WorkflowStepNode } from "./nodes/WorkflowStepNode";
import { TrainingPipelineNode } from "./nodes/TrainingPipelineNode";

export const workflowCanvasNodeTypes = {
  workflow: WorkflowStepNode,
  workflowStep: WorkflowStepNode,
  workflowInput: WorkflowInputNode,
  workflowOutput: WorkflowOutputNode,
  emptyPrompt: EmptyPromptNode,
  connectionGhost: ConnectionGhostNode,
  trainingPipeline: TrainingPipelineNode,
};

// Use xyflow's built-in edge types — built-in edges update SVG paths at the
// DOM level without triggering React re-renders during node drag, unlike
// custom edge components which re-render every frame.
export const workflowCanvasEdgeTypes = {};

export const WORKFLOW_CANVAS_PALETTE = [
  { type: "roboflow_core/object_detection@v1", label: "Object Detection" },
  { type: "roboflow_core/filter@v1", label: "Filter" },
] as const;
