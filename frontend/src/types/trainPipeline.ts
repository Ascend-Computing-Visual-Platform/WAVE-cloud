import type { XYPosition } from "@xyflow/react";

/** Categories mirroring the training domain. */
export type TrainBlockCategory =
  | "data_layer"
  | "model_architecture"
  | "loss_functions"
  | "optimizer_scheduler"
  | "training_control";

/** Field definition for a training block's configuration form. */
export type TrainBlockField =
  | {
      kind: "text";
      name: string;
      label: string;
      placeholder?: string;
      required?: boolean;
    }
  | {
      kind: "number";
      name: string;
      label: string;
      min?: number;
      max?: number;
      step?: number;
      required?: boolean;
    }
  | {
      kind: "select";
      name: string;
      label: string;
      options: { value: string; label: string }[];
    }
  | {
      kind: "toggle";
      name: string;
      label: string;
      default?: boolean;
    }
  | {
      kind: "subgroup";
      name: string;
      label: string;
      /** Expandable sub-options – only visible when parent toggle is enabled. */
      parentToggle?: string;
      fields: TrainBlockField[];
    };

/** Shape of data stored on each train canvas node. */
export type TrainNodeData = {
  blockType: string;
  label: string;
  category: TrainBlockCategory;
  /** Configuration values keyed by field name. */
  config: Record<string, unknown>;
};

/** Serialised node in a TrainPipelineSpec. */
export type TrainSpecNode = {
  id: string;
  type: string;
  position: XYPosition;
  data: TrainNodeData;
};

/** Serialised edge in a TrainPipelineSpec. */
export type TrainSpecEdge = {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string;
  targetHandle?: string;
};

/** A saved version entry in the pipeline history. */
export type PipelineVersion = {
  id: string;
  spec: TrainPipelineSpec;
  savedAt: string; // ISO timestamp
  label: string;   // e.g. "v3 · 2026-07-12"
};

/** Portable training architecture spec (can be embedded in a workflow step). */
export type TrainPipelineSpec = {
  version: "1.0";
  name: string;
  nodes: TrainSpecNode[];
  edges: TrainSpecEdge[];
};

/** Block definition registered in the train block catalog. */
export type TrainBlockDef = {
  type: string;
  label: string;
  description: string;
  icon: string;
  category: TrainBlockCategory;
  fields: TrainBlockField[];
  defaultConfig: Record<string, unknown>;
};
