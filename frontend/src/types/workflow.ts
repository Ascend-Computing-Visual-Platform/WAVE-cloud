import type { Node, Edge } from "@xyflow/react";
import type { WorkflowSpec } from "@/types/workspace";

export type PendingConnectionSource = {
  nodeId: string;
  handleId?: string | null;
};

export type RFNodeData = {
  label: string;
  blockType: string;
  /** Short step key shown in header (e.g. model). */
  stepName?: string;
  /** Block category line (e.g. Object Detection Model). */
  category?: string;
  inputs?: Record<string, unknown>;
  outputs?: Record<string, unknown>;
  /** Set on transient connection-ghost nodes while choosing a block. */
  pendingSource?: PendingConnectionSource;
  /** When inserting on an existing edge: reconnect to this node after pick. */
  pendingTarget?: PendingConnectionSource;
  /** Edge id removed when split completes (optional bookkeeping). */
  splitEdgeId?: string;
};

export type WorkflowState = {
  workflow: WorkflowSpec;
  nodes: Node<RFNodeData>[];
  edges: Edge[];
};
