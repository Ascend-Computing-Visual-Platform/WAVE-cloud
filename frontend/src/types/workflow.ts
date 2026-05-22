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
};
