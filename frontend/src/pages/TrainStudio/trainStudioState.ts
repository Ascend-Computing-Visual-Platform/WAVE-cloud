import type {
  ComputeChip,
  ComputeMarketProvider,
  ComputeProviderName,
  TrainingExecutionMode,
  DatasetFormat,
  ExportFormat,
  TaskSpecPayload,
  TaskTemplate,
  TaskType,
  TrainConfig,
} from "@/types/taskSpec";
import { IS_WAVE_CLIENT } from "@/brand";

export const TRAIN_STUDIO_STORAGE_KEY = "wave.trainStudio.form.v1";
export const TRAIN_STUDIO_CONFIGS_STORAGE_KEY = "wave.trainStudio.savedConfigs.v1";
export const DEFAULT_LOCAL_DATASET_PATH = "E:\\test_drone_data";

export const TASK_LABELS: Record<TaskType, string> = {
  classify: "分类",
  detect: "检测",
  track: "跟踪",
  segment: "分割",
};

export const PROVIDER_LABELS: Record<ComputeProviderName, string> = {
  local_docker: "本地 Docker",
  local_gpu_agent: "本机 GPU Agent",
  ssh_gpu: "SSH GPU",
  huawei_modelarts: "ModelArts",
};

export const EXPORT_LABELS: Record<ExportFormat, string> = {
  torchscript: "TorchScript",
  onnx: "ONNX",
  tensorrt: "TensorRT",
  ascend_om: "Ascend OM",
};

export const PROVIDERS: ComputeProviderName[] = IS_WAVE_CLIENT
  ? ["local_gpu_agent"]
  : ["local_gpu_agent", "local_docker", "ssh_gpu", "huawei_modelarts"];

export const COMPUTE_MARKET_PROVIDER_LABELS: Record<ComputeMarketProvider, string> = {
  autodl: "AutoDL",
  huawei_cloud: "华为云",
  aliyun_cloud: "阿里云",
};

export const COMPUTE_MARKET_PROVIDERS: ComputeMarketProvider[] = [
  "autodl",
  "huawei_cloud",
];

export const COMPUTE_CHIPS: ComputeChip[] = [
  "V100",
  "A100",
  "RTX 3080",
  "RTX 3090",
  "RTX 4080",
  "RTX 4090",
  "RTX 5090",
  "RTX 5090D",
  "H800",
  "RTX PRO 6000",
  "RTX 4090D",
  "Ascend 910B",
  "Ascend 910B2",
  "Ascend 310P",
];

export function computeChipLabel(
  provider: ComputeMarketProvider,
  chip: ComputeChip,
): string {
  if (provider !== "autodl") return chip;
  const labels: Partial<Record<ComputeChip, string>> = {
    "RTX 3090": "RTX 3090-48G",
    "RTX 4080": "RTX 4080(S)-32G",
    "RTX 4090": "RTX 4090-48G",
    "RTX 5090": "RTX 5090-32G",
    H800: "H800-80G",
    "RTX PRO 6000": "RTX PRO 6000-96G",
    "RTX 4090D": "RTX 4090D",
  };
  if (labels[chip]) return labels[chip];
  return chip;
}

export const AUTODL_IMAGE_ENVIRONMENTS = [
  {
    id: "base-image-l2t43iu6uk",
    label: "PyTorch 2.0 / CUDA 11.8 / Ubuntu 20.04",
  },
  {
    id: "base-image-mbr2n4urrc",
    label: "Miniconda / CUDA 11.6 / Ubuntu 20.04",
  },
  {
    id: "base-image-u9r24vthlk",
    label: "PyTorch 1.10 / CUDA 11.3 / Ubuntu 20.04",
  },
  {
    id: "custom",
    label: "自定义镜像 UUID",
  },
] as const;

export type TrainStudioFormState = {
  taskType: TaskType;
  experimentId: string;
  datasetId: string;
  datasetVersionId: string;
  datasetFormat: DatasetFormat;
  datasetPath: string;
  modelName: string;
  modelCheckpoint: string;
  train: TrainConfig;
  distillEnabled: boolean;
  distillTeacher: string;
  pruneEnabled: boolean;
  pruneMethod: "structured" | "unstructured" | "bn_channel" | "magnitude";
  pruneRatio: number;
  pruneFinetuneEpochs: number;
  quantizeEnabled: boolean;
  quantizeMethod: "fp16" | "int8_ptq" | "int8_qat";
  quantizeBackend: "torch" | "onnxruntime" | "tensorrt" | "ascend";
  executionMode: TrainingExecutionMode;
  provider: ComputeProviderName;
  marketProvider: ComputeMarketProvider;
  computeChip: ComputeChip;
  profileId: string;
  maxBudget: number | "";
  maxHours: number | "";
  gpuType: string;
  runtimeImageId: string;
  runtimeImageLabel: string;
  customRuntimeImageId: string;
  exportFormats: ExportFormat[];
  benchmark: boolean;
};

export type SavedTrainStudioConfig = {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  form: TrainStudioFormState;
};

export function defaultTrainStudioForm(): TrainStudioFormState {
  return {
    taskType: "detect",
    experimentId: "",
    datasetId: "local-drone-dataset",
    datasetVersionId: "",
    datasetFormat: "yolo",
    datasetPath: DEFAULT_LOCAL_DATASET_PATH,
    modelName: "yolo26",
    modelCheckpoint: "",
    train: {
      epochs: 50,
      batch: "auto",
      imgsz: 640,
      optimizer: "adamw",
      lr: 0.001,
      workers: 4,
      seed: 42,
    },
    distillEnabled: false,
    distillTeacher: "yolov11",
    pruneEnabled: false,
    pruneMethod: "magnitude",
    pruneRatio: 0.2,
    pruneFinetuneEpochs: 5,
    quantizeEnabled: false,
    quantizeMethod: "int8_ptq",
    quantizeBackend: "ascend",
    executionMode: "local",
    provider: "local_gpu_agent",
    marketProvider: "autodl",
    computeChip: "RTX 4090",
    profileId: "",
    maxBudget: 30,
    maxHours: 2,
    gpuType: "RTX 4090",
    runtimeImageId: "base-image-l2t43iu6uk",
    runtimeImageLabel: "PyTorch 2.0 / CUDA 11.8 / Ubuntu 20.04",
    customRuntimeImageId: "",
    exportFormats: ["onnx"],
    benchmark: true,
  };
}

export function buildTaskSpec(form: TrainStudioFormState): TaskSpecPayload {
  form = enforceClientLocalCompute(form);
  const isCloud = form.executionMode === "cloud";
  return {
    task_type: form.taskType,
    execution_mode: form.executionMode,
    experiment_id: form.experimentId.trim() || null,
    dataset: {
      id: form.datasetId.trim() || "local-drone-dataset",
      version_id: form.datasetVersionId.trim() || null,
      format: form.datasetFormat,
      local_path: form.datasetPath.trim() || null,
    },
    model: {
      name: form.modelName,
      pretrained: true,
      checkpoint: form.modelCheckpoint.trim() || null,
    },
    train: {
      ...form.train,
      epochs: Number(form.train.epochs),
      imgsz: Number(form.train.imgsz),
      lr: Number(form.train.lr),
      workers: Number(form.train.workers),
      seed: Number(form.train.seed),
    },
    compression: {
      distill: {
        enabled: form.distillEnabled,
        teacher_model: form.distillEnabled ? form.distillTeacher || null : null,
        alpha: form.distillEnabled ? 0.5 : null,
        temperature: form.distillEnabled ? 4 : null,
      },
      prune: {
        enabled: form.pruneEnabled,
        method: form.pruneMethod,
        ratio: Number(form.pruneRatio),
        finetune_epochs: Number(form.pruneFinetuneEpochs),
      },
      quantize: {
        enabled: form.quantizeEnabled,
        method: form.quantizeMethod,
        backend: form.quantizeBackend,
      },
    },
    compute: {
      provider: isCloud ? "huawei_modelarts" : "local_gpu_agent",
      profile_id: null,
      max_budget:
        isCloud && form.maxBudget !== "" ? Number(form.maxBudget) : null,
      max_hours:
        isCloud && form.maxHours !== "" ? Number(form.maxHours) : null,
      gpu_type: form.computeChip || form.gpuType.trim() || null,
      image_id: isCloud ? resolveRuntimeImageId(form) : null,
      image_label: isCloud ? resolveRuntimeImageLabel(form) : null,
    },
    export: {
      formats: form.exportFormats.length ? form.exportFormats : ["onnx"],
      benchmark: form.benchmark,
    },
  };
}

export function enforceClientLocalCompute(
  form: TrainStudioFormState,
  localOnly = IS_WAVE_CLIENT,
): TrainStudioFormState {
  if (!localOnly) return form;
  return {
    ...form,
    executionMode: "local",
    provider: "local_gpu_agent",
    profileId: "",
    maxBudget: "",
    maxHours: "",
    customRuntimeImageId: "",
  };
}

export function normalizeTrainStudioForm(
  form: Partial<TrainStudioFormState>,
): TrainStudioFormState {
  const merged = { ...defaultTrainStudioForm(), ...form };
  const marketProvider = COMPUTE_MARKET_PROVIDERS.includes(merged.marketProvider)
    ? merged.marketProvider
    : "autodl";
  const inferredMode: TrainingExecutionMode =
    form.executionMode ??
    (form.provider === "huawei_modelarts" ? "cloud" : "local");
  return enforceClientLocalCompute({
    ...merged,
    marketProvider,
    executionMode: inferredMode,
    provider: inferredMode === "local" ? "local_gpu_agent" : "huawei_modelarts",
    profileId: inferredMode === "local" ? "" : merged.profileId,
  });
}

export function resolveRuntimeImageId(form: TrainStudioFormState): string | null {
  const imageId =
    form.runtimeImageId === "custom" ? form.customRuntimeImageId : form.runtimeImageId;
  return imageId.trim() || null;
}

export function resolveRuntimeImageLabel(form: TrainStudioFormState): string | null {
  if (form.runtimeImageId === "custom") {
    return form.customRuntimeImageId.trim() ? "自定义镜像" : null;
  }
  const preset = AUTODL_IMAGE_ENVIRONMENTS.find((item) => item.id === form.runtimeImageId);
  return preset?.label ?? (form.runtimeImageLabel.trim() || null);
}

export function applyTemplate(
  form: TrainStudioFormState,
  template: TaskTemplate,
): TrainStudioFormState {
  return {
    ...form,
    taskType: template.task_type,
    datasetFormat: template.dataset_formats[0] ?? form.datasetFormat,
    modelName: template.default_model,
    modelCheckpoint: "",
    train: template.default_train,
    exportFormats: [
      template.export_formats.includes("onnx")
        ? "onnx"
        : (template.export_formats[0] ?? "onnx"),
    ],
  };
}

export function loadStoredTrainStudioForm(storageKey = TRAIN_STUDIO_STORAGE_KEY): TrainStudioFormState {
  if (typeof window === "undefined") return defaultTrainStudioForm();
  const raw = window.localStorage.getItem(storageKey);
  if (!raw) return defaultTrainStudioForm();
  try {
    const parsed = JSON.parse(raw) as Partial<TrainStudioFormState>;
    return normalizeTrainStudioForm(parsed);
  } catch {
    return defaultTrainStudioForm();
  }
}

export function saveTrainStudioForm(
  form: TrainStudioFormState,
  storageKey = TRAIN_STUDIO_STORAGE_KEY,
): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(
    storageKey,
    JSON.stringify(enforceClientLocalCompute(form)),
  );
}

export function loadSavedTrainStudioConfigs(
  storageKey = TRAIN_STUDIO_CONFIGS_STORAGE_KEY,
): SavedTrainStudioConfig[] {
  if (typeof window === "undefined") return [];
  const raw = window.localStorage.getItem(storageKey);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as SavedTrainStudioConfig[];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item.id === "string" && typeof item.name === "string")
      .map((item) => ({
        ...item,
        form: normalizeTrainStudioForm(item.form),
      }));
  } catch {
    return [];
  }
}

export function saveNamedTrainStudioConfig(
  name: string,
  form: TrainStudioFormState,
  storageKey = TRAIN_STUDIO_CONFIGS_STORAGE_KEY,
): SavedTrainStudioConfig[] {
  if (typeof window === "undefined") return [];
  const now = new Date().toISOString();
  const trimmedName = name.trim() || `训练配置 ${new Date().toLocaleString()}`;
  const existing = loadSavedTrainStudioConfigs(storageKey);
  const match = existing.find((item) => item.name === trimmedName);
  const next = match
    ? existing.map((item) =>
        item.id === match.id
          ? { ...item, form: enforceClientLocalCompute(form), updatedAt: now }
          : item,
      )
    : [
        {
          id: `cfg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
          name: trimmedName,
          createdAt: now,
          updatedAt: now,
          form: enforceClientLocalCompute(form),
        },
        ...existing,
      ];
  window.localStorage.setItem(storageKey, JSON.stringify(next));
  return next;
}

export function deleteSavedTrainStudioConfig(
  id: string,
  storageKey = TRAIN_STUDIO_CONFIGS_STORAGE_KEY,
): SavedTrainStudioConfig[] {
  if (typeof window === "undefined") return [];
  const next = loadSavedTrainStudioConfigs(storageKey).filter((item) => item.id !== id);
  window.localStorage.setItem(storageKey, JSON.stringify(next));
  return next;
}
