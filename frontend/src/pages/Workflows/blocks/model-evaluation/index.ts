import { workflowRegistry } from "../../registry";
import type { BlockDefinition, StepSchema } from "../../registry/types";
import { valueRefField } from "../shared/schemas";

const MODEL_EVALUATION_BLOCKS: BlockDefinition[] = [
  {
    type: "wave/accuracy_evaluation@v1",
    key: "accuracyEvaluation",
    icon: "far fa-bullseye",
    category: "model_evaluation",
    tags: ["popular"],
  },
  {
    type: "wave/confusion_matrix@v1",
    key: "confusionMatrix",
    icon: "far fa-table",
    category: "model_evaluation",
  },
  {
    type: "wave/visual_analysis@v1",
    key: "visualAnalysis",
    icon: "far fa-magnifying-glass-chart",
    category: "model_evaluation",
  },
  {
    type: "wave/model_comparison@v1",
    key: "modelComparison",
    icon: "far fa-scale-balanced",
    category: "model_evaluation",
    tags: ["popular"],
  },
];

const MODEL_EVALUATION_SCHEMAS: Record<string, StepSchema> = {
  "wave/accuracy_evaluation@v1": {
    stepName: "accuracy_evaluation",
    category: "Accuracy Evaluation",
    icon: "far fa-bullseye",
    fields: [
      {
        kind: "model",
        name: "model_id",
        label: "Model",
        required: true,
      },
      valueRefField("test_dataset_ref", "Test Dataset", {
        required: true,
        icon: "far fa-database",
      }),
    ],
    outputs: [
      { name: "mAP", label: "mAP", icon: "far fa-bullseye" },
      { name: "precision", label: "precision", icon: "far fa-crosshairs" },
      { name: "recall", label: "recall", icon: "far fa-magnet" },
    ],
    defaultInputs: { model_id: "", test_dataset_ref: "" },
  },
  "wave/confusion_matrix@v1": {
    stepName: "confusion_matrix",
    category: "Confusion Matrix",
    icon: "far fa-table",
    fields: [
      {
        kind: "model",
        name: "model_id",
        label: "Model",
        required: true,
      },
      valueRefField("test_dataset_ref", "Test Dataset", {
        required: true,
        icon: "far fa-database",
      }),
    ],
    outputs: [{ name: "matrix", label: "matrix", icon: "far fa-table" }],
    defaultInputs: { model_id: "", test_dataset_ref: "" },
  },
  "wave/visual_analysis@v1": {
    stepName: "visual_analysis",
    category: "Visual Analysis",
    icon: "far fa-magnifying-glass-chart",
    fields: [
      {
        kind: "model",
        name: "model_id",
        label: "Model",
        required: true,
      },
      {
        kind: "select",
        name: "analysis_type",
        label: "Analysis Type",
        options: [
          { value: "fp_fn", label: "False Positives / Negatives" },
          { value: "class_breakdown", label: "Per-Class Breakdown" },
          { value: "confidence_dist", label: "Confidence Distribution" },
        ],
      },
    ],
    outputs: [{ name: "report", label: "report", icon: "far fa-file-chart-column" }],
    defaultInputs: { model_id: "", analysis_type: "fp_fn" },
  },
  "wave/model_comparison@v1": {
    stepName: "model_comparison",
    category: "Model Comparison",
    icon: "far fa-scale-balanced",
    fields: [
      {
        kind: "text",
        name: "model_ids",
        label: "Models",
        required: true,
        hintKey: "blocks.fieldHints.modelIdsCompare",
        placeholder: "model_a, model_b",
      },
      valueRefField("test_dataset_ref", "Test Dataset", {
        required: true,
        icon: "far fa-database",
      }),
    ],
    outputs: [{ name: "comparison_report", label: "comparison_report", icon: "far fa-chart-bar" }],
    defaultInputs: { model_ids: "", test_dataset_ref: "" },
  },
};

export function registerModelEvaluationBlocks(): void {
  workflowRegistry.registerBlocks(MODEL_EVALUATION_BLOCKS);
  workflowRegistry.registerSchemas(MODEL_EVALUATION_SCHEMAS);
}
