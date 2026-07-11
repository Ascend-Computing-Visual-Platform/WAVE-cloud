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
          { value: "yolo26", label: "YOLOv26" },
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
      {
        kind: "number",
        name: "imgsz",
        label: "Image Size",
        min: 32,
        max: 4096,
        hintKey: "blocks.fieldHints.imgsz",
      },
    ],
    advancedFields: [
      {
        kind: "select",
        name: "optimizer",
        label: "Optimizer",
        options: [
          { value: "adamw", label: "AdamW" },
          { value: "adam", label: "Adam" },
          { value: "sgd", label: "SGD" },
          { value: "rmsprop", label: "RMSProp" },
        ],
      },
      {
        kind: "number",
        name: "lr",
        label: "Learning Rate",
        min: 0.00001,
        max: 1,
        step: 0.0001,
      },
      {
        kind: "number",
        name: "workers",
        label: "Workers",
        min: 0,
        max: 128,
      },
      {
        kind: "number",
        name: "seed",
        label: "Random Seed",
        min: 0,
        max: 99999,
      },
      {
        kind: "text",
        name: "device",
        label: "Device",
        placeholder: "0 (GPU 0) or cpu",
        hintKey: "blocks.fieldHints.device",
      },
      {
        kind: "number",
        name: "fraction",
        label: "Data Fraction (0-1)",
        min: 0.01,
        max: 1,
        step: 0.01,
        hintKey: "blocks.fieldHints.fraction",
      },
      {
        kind: "text",
        name: "export_formats",
        label: "Export Formats",
        placeholder: "onnx,torchscript",
        hintKey: "blocks.fieldHints.exportFormats",
      },
      {
        kind: "select",
        name: "task",
        label: "Task Type",
        options: [
          { value: "detect", label: "Detection" },
          { value: "segment", label: "Segmentation" },
          { value: "classify", label: "Classification" },
        ],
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
      imgsz: 640,
      optimizer: "adamw",
      lr: 0.001,
      workers: 4,
      seed: 42,
      device: "0",
      fraction: 1.0,
      export_formats: "onnx",
      task: "detect",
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
          { value: "light", label: "Light (Mosaic 0.5, no MixUp)" },
          { value: "medium", label: "Medium (Mosaic 1.0, MixUp 0.1)" },
          { value: "heavy", label: "Heavy (Mosaic 1.0, MixUp 0.3, CopyPaste)" },
        ],
      },
    ],
    outputs: [
      { name: "augmented_dataset", label: "augmented_dataset", icon: "far fa-database" },
    ],
    defaultInputs: { dataset_ref: "", preset: "medium" },
    descriptionKey: "blocks.descriptions.dataAugmentation",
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
        max: 10,
      },
    ],
    advancedFields: [
      {
        kind: "number",
        name: "epochs",
        label: "Epochs per Trial",
        min: 1,
        max: 500,
      },
      {
        kind: "number",
        name: "imgsz",
        label: "Image Size",
        min: 32,
        max: 4096,
      },
    ],
    outputs: [
      { name: "best_params", label: "best_params", icon: "far fa-star" },
      { name: "trial_jobs", label: "trial_jobs", icon: "far fa-list" },
    ],
    defaultInputs: { training_job_ref: "", trials: 5, epochs: 50, imgsz: 640 },
    descriptionKey: "blocks.descriptions.hyperparameterTuning",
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
