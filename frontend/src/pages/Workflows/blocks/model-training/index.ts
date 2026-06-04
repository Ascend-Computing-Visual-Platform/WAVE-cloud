import { workflowRegistry } from "../../registry";
import type { BlockDefinition, StepSchema } from "../../registry/types";
import { valueRefField } from "../shared/schemas";

const MODEL_TRAINING_BLOCKS: BlockDefinition[] = [
  {
    type: "wave/training_config@v1",
    key: "trainingConfig",
    icon: "far fa-sliders",
    category: "model_training",
    tags: ["popular"],
  },
  {
    type: "wave/data_augmentation@v1",
    key: "dataAugmentation",
    icon: "far fa-shuffle",
    category: "model_training",
    tags: ["popular"],
  },
  {
    type: "wave/hyperparameter_tuning@v1",
    key: "hyperparameterTuning",
    icon: "far fa-microchip",
    category: "model_training",
  },
  {
    type: "wave/training_monitor@v1",
    key: "trainingMonitor",
    icon: "far fa-chart-area",
    category: "model_training",
  },
];

const MODEL_TRAINING_SCHEMAS: Record<string, StepSchema> = {
  "wave/training_config@v1": {
    stepName: "training_config",
    category: "Training Config",
    icon: "far fa-sliders",
    fields: [
      valueRefField("dataset_ref", "Dataset", {
        required: true,
        hintKey: "blocks.fieldHints.datasetRefTraining",
        icon: "far fa-database",
      }),
      {
        kind: "select",
        name: "architecture",
        label: "Architecture",
        options: [
          { value: "yolov8", label: "YOLOv8" },
          { value: "yolov11", label: "YOLOv11" },
          { value: "rtdetr", label: "RT-DETR" },
          { value: "classifier", label: "Classification" },
        ],
      },
      {
        kind: "number",
        name: "epochs",
        label: "Epochs",
        required: true,
        min: 1,
        max: 500,
      },
      {
        kind: "number",
        name: "batch_size",
        label: "Batch Size",
        min: 1,
        max: 128,
      },
    ],
    outputs: [
      { name: "training_job", label: "training_job", icon: "far fa-graduation-cap" },
      { name: "model_checkpoint", label: "model_checkpoint", icon: "far fa-save" },
    ],
    defaultInputs: {
      dataset_ref: "",
      architecture: "yolov8",
      epochs: 100,
      batch_size: 16,
    },
  },
  "wave/data_augmentation@v1": {
    stepName: "data_augmentation",
    category: "Data Augmentation",
    icon: "far fa-shuffle",
    fields: [
      valueRefField("dataset_ref", "Dataset", {
        required: true,
        icon: "far fa-database",
      }),
      {
        kind: "select",
        name: "preset",
        label: "Augmentation Preset",
        options: [
          { value: "light", label: "Light" },
          { value: "medium", label: "Medium" },
          { value: "heavy", label: "Heavy" },
        ],
      },
    ],
    outputs: [{ name: "augmented_dataset", label: "augmented_dataset", icon: "far fa-database" }],
    defaultInputs: { dataset_ref: "", preset: "medium" },
  },
  "wave/hyperparameter_tuning@v1": {
    stepName: "hyperparameter_tuning",
    category: "Hyperparameter Tuning",
    icon: "far fa-microchip",
    fields: [
      valueRefField("training_job_ref", "Training Job", {
        required: true,
        icon: "far fa-graduation-cap",
      }),
      {
        kind: "number",
        name: "trials",
        label: "Trials",
        min: 1,
        max: 100,
      },
    ],
    outputs: [{ name: "best_params", label: "best_params", icon: "far fa-star" }],
    defaultInputs: { training_job_ref: "", trials: 20 },
  },
  "wave/training_monitor@v1": {
    stepName: "training_monitor",
    category: "Training Monitor",
    icon: "far fa-chart-area",
    fields: [
      valueRefField("training_job_ref", "Training Job", {
        required: true,
        icon: "far fa-graduation-cap",
      }),
    ],
    outputs: [
      { name: "metrics", label: "metrics", icon: "far fa-chart-line" },
      { name: "logs", label: "logs", icon: "far fa-terminal" },
    ],
    defaultInputs: { training_job_ref: "" },
  },
};

export function registerModelTrainingBlocks(): void {
  workflowRegistry.registerBlocks(MODEL_TRAINING_BLOCKS);
  workflowRegistry.registerSchemas(MODEL_TRAINING_SCHEMAS);
}
