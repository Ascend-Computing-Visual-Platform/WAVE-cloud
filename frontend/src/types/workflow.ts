<<<<<<< Updated upstream
import type { Node, Edge } from "@xyflow/react";
import type { WorkflowSpec } from "@/types/workspace";

export type RFNodeData = {
  label: string;
  blockType: string;
  inputs?: Record<string, unknown>;
  outputs?: Record<string, unknown>;
};

export type WorkflowState = {
  workflow: WorkflowSpec;
  nodes: Node<RFNodeData>[];
  edges: Edge[];
=======
export type WorkflowInput = {
  type: "WorkflowImage" | "WorkflowParameter" | string;
  name: string;
  default_value?: unknown;
};

export type WorkflowStep = {
  type: string;
  name: string;
  [key: string]: unknown;
};

export type WorkflowOutput = {
  type: string;
  name: string;
  selector: string;
  coordinates_system?: string;
};

export type WorkflowDefinition = {
  version: string;
  inputs: WorkflowInput[];
  steps: WorkflowStep[];
  outputs: WorkflowOutput[];
};

export type ChatMessage = {
  id: string;
  sender: "user" | "ai";
  timestamp: number;
  content: string;
  workflow_update?: WorkflowDefinition;
};

export type RFNodeData = {
  label: string;
  type: string;
  config: Record<string, unknown>;
>>>>>>> Stashed changes
};
