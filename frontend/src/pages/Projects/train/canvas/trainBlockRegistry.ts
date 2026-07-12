import type { TrainBlockDef, TrainBlockCategory } from "@/types/trainPipeline";

const CATEGORY_META: Record<TrainBlockCategory, { icon: string; colorClass: string; title: string; description: string }> = {
  data_layer:           { icon: "far fa-database",        colorClass: "teal",    title: "Data Layer",          description: "Dataset loading, augmentation, and splitting" },
  model_architecture:   { icon: "far fa-cubes",           colorClass: "purple",  title: "Model Architecture",  description: "Backbone, neck, and head configuration" },
  loss_functions:       { icon: "far fa-chart-scatter",    colorClass: "orange",  title: "Loss Functions",      description: "Loss computation and combination" },
  optimizer_scheduler:  { icon: "far fa-gauge-high",      colorClass: "blue",    title: "Optimizer & Scheduler", description: "Optimizer and learning rate scheduling" },
  training_control:     { icon: "far fa-sliders",         colorClass: "green",   title: "Training Control",    description: "Engine, stopping, checkpoints, and logging" },
};

export function getCategoryMeta(cat: TrainBlockCategory) {
  return CATEGORY_META[cat];
}
export function getCategoryList() {
  return Object.entries(CATEGORY_META).map(([id, meta]) => ({
    id: id as TrainBlockCategory,
    ...meta,
  }));
}

/**
 * All training blocks with their configurable fields.
 */
export const TRAIN_BLOCKS: TrainBlockDef[] = [
  // ── Data Layer ──────────────────────────────────────────────
  {
    type: "train/dataset_loader",
    label: "Dataset Loader",
    description: "Load and prepare the dataset for training",
    icon: "far fa-folder-open",
    category: "data_layer",
    fields: [
      { kind: "text",     name: "project_id",  label: "Project ID",  required: true },
      { kind: "text",     name: "version",     label: "Version",     placeholder: "latest" },
      { kind: "number",   name: "image_size",  label: "Image Size",  min: 32, max: 4096 },
      { kind: "number",   name: "batch_size",  label: "Batch Size",  min: 1, max: 512 },
    ],
    defaultConfig: { project_id: "", version: "latest", image_size: 640, batch_size: 16 },
  },
  {
    type: "train/data_augment",
    label: "Data Augmentation",
    description: "Apply augmentation transforms to training data",
    icon: "far fa-shuffle",
    category: "data_layer",
    fields: [
      { kind: "toggle",   name: "hflip_enabled",      label: "Random Horizontal Flip" },
      {
        kind: "subgroup", name: "hflip", label: "Horizontal Flip Options",
        parentToggle: "hflip_enabled",
        fields: [
          { kind: "number", name: "hflip_prob", label: "Probability", min: 0, max: 1, step: 0.05 },
        ],
      },
      { kind: "toggle",   name: "mosaic_enabled",     label: "Mosaic" },
      {
        kind: "subgroup", name: "mosaic", label: "Mosaic Options",
        parentToggle: "mosaic_enabled",
        fields: [
          { kind: "number", name: "mosaic_grid", label: "Grid Size", min: 2, max: 4 },
        ],
      },
      { kind: "toggle",   name: "mixup_enabled",      label: "MixUp" },
      {
        kind: "subgroup", name: "mixup", label: "MixUp Options",
        parentToggle: "mixup_enabled",
        fields: [
          { kind: "number", name: "mixup_alpha", label: "Alpha", min: 0.1, max: 2, step: 0.1 },
        ],
      },
      { kind: "toggle",   name: "rotation_enabled",   label: "Random Rotation" },
      {
        kind: "subgroup", name: "rotation", label: "Rotation Options",
        parentToggle: "rotation_enabled",
        fields: [
          { kind: "number", name: "rotation_degrees", label: "Degrees", min: 0, max: 180, step: 5 },
        ],
      },
      { kind: "toggle",   name: "color_jitter_enabled", label: "Color Jitter" },
      {
        kind: "subgroup", name: "color_jitter", label: "Color Jitter Options",
        parentToggle: "color_jitter_enabled",
        fields: [
          { kind: "number", name: "brightness", label: "Brightness", min: 0, max: 1, step: 0.1 },
          { kind: "number", name: "contrast",   label: "Contrast",   min: 0, max: 1, step: 0.1 },
          { kind: "number", name: "saturation", label: "Saturation", min: 0, max: 1, step: 0.1 },
        ],
      },
    ],
    defaultConfig: {
      hflip_enabled: true,       hflip_prob: 0.5,
      mosaic_enabled: true,      mosaic_grid: 4,
      mixup_enabled: false,      mixup_alpha: 0.5,
      rotation_enabled: false,   rotation_degrees: 10,
      color_jitter_enabled: false, brightness: 0.2, contrast: 0.2, saturation: 0.2,
    },
  },
  {
    type: "train/train_val_split",
    label: "Train/Val Split",
    description: "Split dataset into training and validation sets",
    icon: "far fa-code-branch",
    category: "data_layer",
    fields: [
      { kind: "number", name: "train_ratio", label: "Train Ratio", min: 0.5, max: 0.95, step: 0.05 },
      { kind: "number", name: "val_ratio",   label: "Val Ratio",   min: 0.05, max: 0.5, step: 0.05 },
    ],
    defaultConfig: { train_ratio: 0.8, val_ratio: 0.2 },
  },

  // ── Model Architecture ──────────────────────────────────────
  {
    type: "train/backbone",
    label: "Backbone Selector",
    description: "Choose the backbone network for feature extraction",
    icon: "far fa-sitemap",
    category: "model_architecture",
    fields: [
      {
        kind: "select", name: "backbone", label: "Backbone",
        options: [
          { value: "yolov8-n",   label: "YOLOv8-n" },
          { value: "yolov8-s",   label: "YOLOv8-s" },
          { value: "yolov8-m",   label: "YOLOv8-m" },
          { value: "yolov8-l",   label: "YOLOv8-l" },
          { value: "yolov8-x",   label: "YOLOv8-x" },
          { value: "resnet50",   label: "ResNet50" },
          { value: "mobilenetv3", label: "MobileNetV3" },
        ],
      },
    ],
    defaultConfig: { backbone: "yolov8-n" },
  },
  {
    type: "train/neck",
    label: "Neck",
    description: "Feature pyramid / path aggregation neck",
    icon: "far fa-layer-group",
    category: "model_architecture",
    fields: [
      {
        kind: "select", name: "neck_type", label: "Neck Type",
        options: [
          { value: "fpn",   label: "FPN" },
          { value: "pan",   label: "PAN" },
          { value: "bifpn", label: "BiFPN" },
        ],
      },
    ],
    defaultConfig: { neck_type: "pan" },
  },
  {
    type: "train/head",
    label: "Head",
    description: "Task-specific head for detection, segmentation, or classification",
    icon: "far fa-bullseye",
    category: "model_architecture",
    fields: [
      {
        kind: "select", name: "head_type", label: "Head Type",
        options: [
          { value: "detection",      label: "Detection" },
          { value: "segmentation",   label: "Segmentation" },
          { value: "classification", label: "Classification" },
        ],
      },
    ],
    defaultConfig: { head_type: "detection" },
  },

  // ── Loss Functions ──────────────────────────────────────────
  {
    type: "train/ciou_loss",
    label: "CIoU Loss",
    description: "Complete IoU bounding box regression loss",
    icon: "far fa-vector-square",
    category: "loss_functions",
    fields: [
      { kind: "number", name: "weight", label: "Loss Weight", min: 0, max: 10, step: 0.1 },
    ],
    defaultConfig: { weight: 1.0 },
  },
  {
    type: "train/focal_loss",
    label: "Focal Loss",
    description: "Focal loss for addressing class imbalance",
    icon: "far fa-crosshairs",
    category: "loss_functions",
    fields: [
      { kind: "number", name: "weight", label: "Weight", min: 0, max: 10, step: 0.1 },
      { kind: "number", name: "gamma",  label: "Gamma",  min: 0, max: 5, step: 0.5 },
      { kind: "number", name: "alpha",  label: "Alpha",  min: 0, max: 1, step: 0.05 },
    ],
    defaultConfig: { weight: 1.0, gamma: 1.5, alpha: 0.25 },
  },
  {
    type: "train/dice_loss",
    label: "Dice Loss",
    description: "Dice similarity coefficient loss for segmentation",
    icon: "far fa-circle-dot",
    category: "loss_functions",
    fields: [
      { kind: "number", name: "weight", label: "Loss Weight", min: 0, max: 10, step: 0.1 },
    ],
    defaultConfig: { weight: 1.0 },
  },
  {
    type: "train/loss_combiner",
    label: "Loss Combiner",
    description: "Combine multiple loss functions with weights",
    icon: "far fa-merge",
    category: "loss_functions",
    fields: [
      { kind: "number", name: "box_weight",  label: "BBox Weight",  min: 0, max: 10, step: 0.1 },
      { kind: "number", name: "cls_weight",  label: "Class Weight", min: 0, max: 10, step: 0.1 },
      { kind: "number", name: "dfl_weight",  label: "DFL Weight",   min: 0, max: 10, step: 0.1 },
    ],
    defaultConfig: { box_weight: 7.5, cls_weight: 0.5, dfl_weight: 1.5 },
  },

  // ── Optimizer & Scheduler ───────────────────────────────────
  {
    type: "train/optimizer",
    label: "Optimizer",
    description: "Configure the optimizer for training",
    icon: "far fa-gauge-high",
    category: "optimizer_scheduler",
    fields: [
      {
        kind: "select", name: "optimizer_type", label: "Optimizer",
        options: [
          { value: "sgd",   label: "SGD" },
          { value: "adamw", label: "AdamW" },
        ],
      },
      { kind: "number", name: "lr",              label: "Learning Rate",     min: 0.00001, max: 1, step: 0.0001 },
      { kind: "number", name: "momentum",        label: "Momentum (SGD)",    min: 0, max: 0.999, step: 0.01 },
      { kind: "number", name: "weight_decay",    label: "Weight Decay",      min: 0, max: 0.1, step: 0.0001 },
      { kind: "text",   name: "betas",           label: "Betas (AdamW)",     placeholder: "0.9,0.999" },
    ],
    defaultConfig: { optimizer_type: "sgd", lr: 0.01, momentum: 0.937, weight_decay: 0.0005, betas: "0.9,0.999" },
  },
  {
    type: "train/lr_scheduler",
    label: "LR Scheduler",
    description: "Learning rate scheduling strategy",
    icon: "far fa-chart-line-down",
    category: "optimizer_scheduler",
    fields: [
      {
        kind: "select", name: "scheduler_type", label: "Scheduler",
        options: [
          { value: "step_decay",     label: "Step Decay" },
          { value: "cosine",          label: "Cosine Annealing" },
          { value: "warmup_cosine",   label: "Warmup + Cosine" },
        ],
      },
      { kind: "number", name: "step_size",    label: "Step Size (Step)",      min: 1, max: 500 },
      { kind: "number", name: "gamma",        label: "Gamma (Step)",          min: 0.01, max: 1, step: 0.01 },
      { kind: "number", name: "T_max",        label: "T_max (Cosine)",        min: 1, max: 500 },
      { kind: "number", name: "eta_min",      label: "Eta Min (Cosine)",      min: 0, max: 0.1, step: 0.0001 },
      { kind: "number", name: "warmup_epochs", label: "Warmup Epochs",        min: 1, max: 50 },
    ],
    defaultConfig: { scheduler_type: "cosine", step_size: 30, gamma: 0.1, T_max: 100, eta_min: 0.0001, warmup_epochs: 5 },
  },

  // ── Training Control ────────────────────────────────────────
  {
    type: "train/trainer_engine",
    label: "Trainer Engine",
    description: "Core training loop configuration",
    icon: "far fa-engine",
    category: "training_control",
    fields: [
      { kind: "number", name: "epochs",  label: "Epochs", min: 1, max: 1000 },
      {
        kind: "select", name: "device", label: "Device",
        options: [
          { value: "cuda", label: "CUDA (GPU)" },
          { value: "npu",  label: "NPU (Ascend)" },
          { value: "cpu",  label: "CPU" },
        ],
      },
      { kind: "number", name: "workers", label: "Workers", min: 0, max: 128 },
    ],
    defaultConfig: { epochs: 100, device: "cuda", workers: 8 },
  },
  {
    type: "train/early_stopping",
    label: "Early Stopping",
    description: "Stop training when metric stops improving",
    icon: "far fa-hand",
    category: "training_control",
    fields: [
      { kind: "number", name: "patience", label: "Patience", min: 1, max: 100 },
      {
        kind: "select", name: "monitor", label: "Monitor Metric",
        options: [
          { value: "mAP50",    label: "mAP@50" },
          { value: "mAP50_95", label: "mAP@50:95" },
          { value: "val_loss", label: "Val Loss" },
        ],
      },
    ],
    defaultConfig: { patience: 10, monitor: "mAP50" },
  },
  {
    type: "train/checkpoint_saver",
    label: "Checkpoint Saver",
    description: "Save model checkpoints during training",
    icon: "far fa-floppy-disk",
    category: "training_control",
    fields: [
      { kind: "number", name: "save_freq",     label: "Save Frequency (epochs)", min: 1, max: 100 },
      { kind: "toggle", name: "save_best_only", label: "Save Best Only" },
    ],
    defaultConfig: { save_freq: 10, save_best_only: true },
  },
  {
    type: "train/metrics_logger",
    label: "Metrics Logger",
    description: "Log training metrics for monitoring",
    icon: "far fa-chart-simple",
    category: "training_control",
    fields: [
      { kind: "toggle", name: "log_mAP50",    label: "mAP@50" },
      { kind: "toggle", name: "log_mAP50_95", label: "mAP@50:95" },
      { kind: "toggle", name: "log_precision", label: "Precision" },
      { kind: "toggle", name: "log_recall",   label: "Recall" },
    ],
    defaultConfig: { log_mAP50: true, log_mAP50_95: true, log_precision: true, log_recall: true },
  },
];

/** Lookup a block definition by type. */
export function getTrainBlock(type: string): TrainBlockDef | undefined {
  return TRAIN_BLOCKS.find((b) => b.type === type);
}

/** Blocks grouped by category for the picker UI. */
export function getTrainBlocksByCategory(): Record<TrainBlockCategory, TrainBlockDef[]> {
  const map: Record<string, TrainBlockDef[]> = {};
  for (const block of TRAIN_BLOCKS) {
    (map[block.category] ??= []).push(block);
  }
  return map as Record<TrainBlockCategory, TrainBlockDef[]>;
}
