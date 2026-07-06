export type TaskType = "classify" | "detect" | "track" | "segment";
export type DatasetFormat = "imagefolder" | "yolo" | "coco" | "coco-seg" | "mot";
export type ComputeProviderName =
  | "local_docker"
  | "ssh_gpu"
  | "huawei_modelarts"
  | "aliyun_pai";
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
