import type { ComponentType } from "react";
import type { Node, NodeProps } from "@xyflow/react";
import type { RFNodeData } from "@/types/workflow";

export type BlockItemTag = "popular" | "gpu" | "inDevelopment";

export type BlockCategory =
  | "data_input"
  | "annotation"
  | "model"
  | "model_training"
  | "model_evaluation"
  | "deployment"
  | "flow_control"
  | "visualization"
  | "transformation"
  | "data_storage"
  | "notifications"
  | "video"
  | "classical_cv"
  | "advanced"
  | "industrial"
  | "custom";

export interface BlockDefinition {
  type: string;
  key: string;
  icon?: string;
  tags?: BlockItemTag[];
  custom?: boolean;
  category: BlockCategory;
  /** 仓库内源码路径（用于工具栏「代码」跳转 GitHub） */
  sourcePath?: string;
  sourceLine?: number;
}

export type StepField =
  | {
      kind: "image_ref";
      name: string;
      label: string;
      required?: boolean;
      hintKey?: string;
      icon?: string;
    }
  | {
      kind: "value_ref";
      name: string;
      label: string;
      required?: boolean;
      hintKey?: string;
      icon?: string;
      placeholder?: string;
    }
  | {
      kind: "model";
      name: string;
      label: string;
      required?: boolean;
      hintKey?: string;
    }
  | {
      kind: "select";
      name: string;
      label: string;
      hintKey?: string;
      options: { value: string; label: string }[];
    }
  | {
      kind: "text";
      name: string;
      label: string;
      required?: boolean;
      hintKey?: string;
      placeholder?: string;
    }
  | {
      kind: "number";
      name: string;
      label: string;
      required?: boolean;
      hintKey?: string;
      min?: number;
      max?: number;
      step?: number;
    }
  | {
      kind: "custom";
      name: string;
      label: string;
      required?: boolean;
      hintKey?: string;
      componentKey: string;
    };

export type StepOutput = {
  name: string;
  label: string;
  icon: string;
};

export type WorkflowStepNodeProps = NodeProps<Node<RFNodeData>>;

export type StepFieldComponentProps = {
  field: StepField;
  value: string;
  onChange: (v: string) => void;
  onClear: () => void;
};

export interface StepSchema {
  stepName: string;
  category: string;
  icon: string;
  fields: StepField[];
  /** Extra fields shown after expanding "Additional Properties". */
  advancedFields?: StepField[];
  outputs: StepOutput[];
  defaultInputs: Record<string, unknown>;
  descriptionKey?: string;
  customNodeComponent?: ComponentType<WorkflowStepNodeProps>;
}

export interface CategoryConfig {
  id: BlockCategory;
  titleKey: string;
  descriptionKey: string;
  icon: string;
  colorClass: string;
  /** Display order in AddBlockPicker (lower = earlier). */
  order: number;
}

/** Alias for backward compatibility with canvas code. */
export type StepDefinition = StepSchema;

export type WorkflowBlockItem = {
  type: string;
  label: string;
  description: string;
  icon: string;
  tags: BlockItemTag[];
  custom?: boolean;
};

export type WorkflowBlockSection = {
  id: string;
  title: string;
  description: string;
  icon: string;
  colorClass: string;
  items: WorkflowBlockItem[];
};
