import type { JobItem } from "@/types/api";

export type TaskType = "classify" | "detect" | "track" | "segment";
export type DatasetFormat =
  | "imagefolder"
  | "mask-pairs"
  | "yolo"
  | "coco"
  | "coco-seg"
  | "mot";
export type ComputeProviderName =
  | "local_docker"
  | "local_gpu_agent"
  | "ssh_gpu"
  | "huawei_modelarts";
export type TrainingExecutionMode = "local" | "cloud";
export type ComputeMarketProvider = "autodl" | "huawei_cloud" | "aliyun_cloud";
export type ComputeChip =
  | "V100"
  | "A100"
  | "RTX 3080"
  | "RTX 3090"
  | "RTX 4080"
  | "RTX 4090"
  | "RTX 5090"
  | "RTX 5090D"
  | "H800"
  | "RTX PRO 6000"
  | "RTX 4090D"
  | "Ascend 910B"
  | "Ascend 910B2"
  | "Ascend 310P";
export type ExportFormat = "torchscript" | "onnx" | "tensorrt" | "ascend_om";

export type TaskModel = {
  name: string;
  label: string;
  family: string;
  tasks: TaskType[];
  pretrained: boolean;
};

export type TaskTemplate = {
  task_type: TaskType;
  label: string;
  description: string;
  dataset_formats: DatasetFormat[];
  recommended_models: TaskModel[];
  default_model: string;
  default_train: TrainConfig;
  compression_strategies: string[];
  export_formats: ExportFormat[];
  form_fields: string[];
};

export type TrainConfig = {
  epochs: number;
  batch: number | "auto";
  imgsz: number;
  optimizer: string;
  lr: number;
  workers: number;
  seed: number;
};

export type TaskSpecPayload = {
  task_type: TaskType;
  execution_mode: TrainingExecutionMode;
  experiment_id?: string | null;
  dataset: {
    id: string;
    version_id: string | null;
    format: DatasetFormat;
    local_path: string | null;
  };
  model: {
    family?: string | null;
    name: string;
    pretrained: boolean;
    checkpoint: string | null;
  };
  train: TrainConfig;
  compression: {
    distill: {
      enabled: boolean;
      teacher_model: string | null;
      alpha: number | null;
      temperature: number | null;
    };
    prune: {
      enabled: boolean;
      method: "structured" | "unstructured" | "bn_channel" | "magnitude";
      ratio: number;
      finetune_epochs: number;
    };
    quantize: {
      enabled: boolean;
      method: "fp16" | "int8_ptq" | "int8_qat";
      backend: "torch" | "onnxruntime" | "tensorrt" | "ascend";
    };
  };
  compute: {
    provider: ComputeProviderName;
    profile_id: string | null;
    max_budget: number | null;
    max_hours: number | null;
    gpu_type: string | null;
    image_id: string | null;
    image_label: string | null;
  };
  export: {
    formats: ExportFormat[];
    benchmark: boolean;
  };
};

export type PipelineArtifact = {
  name: string;
  kind: string;
  path?: string | null;
};

export type PipelineStep = {
  id: string;
  type: string;
  name: string;
  status: string;
  inputs: Record<string, unknown>;
  outputs: Record<string, unknown>;
  logs: string[];
  artifacts: PipelineArtifact[];
};

export type PipelinePreview = {
  id: string;
  status: string;
  task_type: TaskType;
  provider: ComputeProviderName;
  steps: PipelineStep[];
  estimated: Record<string, unknown>;
};

export type DryRunCommand = {
  provider: ComputeProviderName;
  command: string;
  commands: string[];
  working_directory?: string | null;
  required_profile_fields: string[];
  safety_notes: string[];
  submit_payload_preview: Record<string, unknown>;
};

export type PipelineJobCreateResult = {
  job: JobItem;
  pipeline: PipelinePreview;
  dry_run: DryRunCommand;
  warnings: string[];
  remote_job_id?: string | null;
  accelerator?: string | null;
};

export type ComputeSku = {
  id: string;
  provider: ComputeMarketProvider;
  provider_label: string;
  chip: ComputeChip;
  gpu_memory_gb: number;
  cpu_cores: number;
  memory_gb: number;
  system_disk_gb: number;
  data_disk_gb: number;
  region: string;
  image: string;
  price_cents_per_hour: number;
  currency: string;
  available_count: number;
  enabled: boolean;
  mock_price: boolean;
  notes: string[];
};

export type RuntimePlan = {
  min_vram_gb: number;
  recommended_vram_gb: number;
  cpu_cores: number;
  memory_gb: number;
  system_disk_gb: number;
  data_disk_gb: number;
  image: string;
  reason: string[];
};

export type ComputeQuote = {
  selected_sku: ComputeSku | null;
  alternatives: ComputeSku[];
  runtime_plan: RuntimePlan;
  estimated_cost_cents: number;
  currency: string;
  max_hours: number;
  enough_balance: boolean | null;
  warnings: string[];
};

export type BillingAccount = {
  currency: string;
  balance_cents: number;
  frozen_cents: number;
  available_cents: number;
  mock: boolean;
};

export type AutoDLWalletBalance = {
  currency: string;
  cash_balance_milli_cny: number;
  voucher_balance_milli_cny: number;
  available_milli_cny: number;
  accumulate_milli_cny: number;
  source: "autodl";
  recharge_url: string;
};

export type HuaweiWalletBalance = {
  currency: string;
  cash_balance_milli_cny: number;
  bonus_balance_milli_cny: number;
  deposit_balance_milli_cny: number;
  credit_limit_milli_cny: number;
  debt_milli_cny: number;
  available_milli_cny: number;
  source: "huawei_bss";
  billing_url: string;
  recharge_url: string;
};

export type ComputeSession = {
  id: string;
  provider: ComputeMarketProvider;
  sku_id: string;
  chip: ComputeChip;
  status: string;
  instance_id: string | null;
  job_id: string | null;
  max_hours: number;
  price_cents_per_hour: number;
  estimated_hold_cents: number;
  actual_cost_cents: number;
  runtime_plan: RuntimePlan;
  provider_payload: Record<string, unknown>;
  created_at: string | null;
  started_at: string | null;
  stopped_at: string | null;
};

export type ComputeProviderReadiness = {
  label: string;
  configured: boolean;
  required: string[];
  configured_keys: string[];
  missing: string[];
  docs_url: string;
  next_steps: string[];
  execution_enabled: boolean;
  ready_for_training: boolean;
};

export type ComputeProviderStatus = {
  mode: "simulation" | "live";
  live_execution_enabled: boolean;
  autodl_real_create_enabled: boolean;
  autodl_project_training_enabled: boolean;
  modelarts_project_training_enabled: boolean;
  aliyun_project_training_enabled: boolean;
  job_sync: {
    strategy: "embedded" | "external";
    embedded_enabled: boolean;
    external_worker_required: boolean;
  };
  providers: Record<ComputeMarketProvider, ComputeProviderReadiness>;
};

export type YoloSplitCheck = {
  name: string;
  image_dir?: string | null;
  label_dir?: string | null;
  image_count: number;
  label_count: number;
  missing_label_count: number;
};

export type YoloDatasetCheck = {
  valid: boolean;
  root: string;
  data_yaml_found: boolean;
  data_yaml_path?: string | null;
  splits: YoloSplitCheck[];
  errors: string[];
  warnings: string[];
};

export type DatasetSplitCheck = {
  name: string;
  image_dir?: string | null;
  image_count: number;
  class_count: number;
  classes: string[];
};

export type DatasetStructureCheck = {
  valid: boolean;
  task_type: TaskType;
  format: DatasetFormat;
  root: string;
  image_count: number;
  class_count: number;
  classes: string[];
  splits: DatasetSplitCheck[];
  errors: string[];
  warnings: string[];
};
