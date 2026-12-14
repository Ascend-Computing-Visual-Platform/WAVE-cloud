from __future__ import annotations

import re
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

TaskType = Literal["classify", "detect", "track", "segment"]
DatasetFormat = Literal[
    "imagefolder",
    "mask-pairs",
    "yolo",
    "coco",
    "coco-seg",
    "mot",
]
ModelFamily = Literal[
    "alexnet",
    "resnet",
    "mobilenet",
    "efficientnet",
    "yolo",
    "rtdetr",
    "segformer",
    "deeplab",
    "siamfcpp",
    "bytetrack",
    "botsort",
    "unet",
]
BatchSize = int | Literal["auto"]
PruneMethod = Literal["structured", "unstructured", "bn_channel", "magnitude"]
QuantizeMethod = Literal["fp16", "int8_ptq", "int8_qat"]
QuantizeBackend = Literal["torch", "onnxruntime", "tensorrt", "ascend"]
ComputeProviderName = Literal[
    "local_docker",
    "local_gpu_agent",
    "ssh_gpu",
    "huawei_modelarts",
]
ExecutionMode = Literal["local", "cloud"]
LOCAL_EXECUTION_PROVIDERS = frozenset({"local_docker", "local_gpu_agent", "ssh_gpu"})
CLOUD_EXECUTION_PROVIDERS = frozenset({"huawei_modelarts"})
ExportFormat = Literal["torchscript", "onnx", "tensorrt", "ascend_om"]


MODEL_CATALOG: dict[str, dict[str, object]] = {
    "alexnet": {
        "label": "AlexNet",
        "family": "alexnet",
        "tasks": ["classify"],
    },
    "resnet50": {
        "label": "ResNet50",
        "family": "resnet",
        "tasks": ["classify"],
    },
    "yolov5": {
        "label": "YOLOv5",
        "family": "yolo",
        "tasks": ["detect"],
    },
    "yolov8": {
        "label": "YOLOv8",
        "family": "yolo",
        "tasks": ["detect", "segment"],
    },
    "yolov11": {
        "label": "YOLOv11",
        "family": "yolo",
        "tasks": ["detect", "segment"],
    },
    "yolo11": {
        "label": "YOLO11",
        "family": "yolo",
        "tasks": ["detect", "segment"],
    },
    "yolo26": {
        "label": "YOLOv26",
        "family": "yolo",
        "tasks": ["detect"],
    },
    "siamfcpp": {
        "label": "SiamFC++",
        "family": "siamfcpp",
        "tasks": ["track"],
    },
    "bytetrack": {
        "label": "ByteTrack",
        "family": "bytetrack",
        "tasks": ["track"],
    },
    "unet": {
        "label": "UNET",
        "family": "unet",
        "tasks": ["segment"],
    },
    "unetpp": {
        "label": "UNET++",
        "family": "unet",
        "tasks": ["segment"],
    },
}

TASK_DEFAULTS: dict[str, dict[str, str]] = {
    "classify": {"format": "imagefolder", "model": "resnet50"},
    "detect": {"format": "yolo", "model": "yolo26"},
    "track": {"format": "mot", "model": "bytetrack"},
    "segment": {"format": "coco-seg", "model": "unetpp"},
}

TASK_DATASET_FORMATS: dict[str, set[str]] = {
    "classify": {"imagefolder"},
    "detect": {"yolo", "coco"},
    "track": {"mot", "yolo"},
    "segment": {"mask-pairs", "coco-seg", "coco", "yolo"},
}


class DatasetSpec(BaseModel):
    id: str = Field(default="local-drone-dataset", min_length=1)
    version_id: str | None = None
    format: DatasetFormat | None = None
    local_path: str | None = None

    @field_validator("id")
    @classmethod
    def _strip_id(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("dataset.id cannot be empty")
        return value

    @field_validator("local_path")
    @classmethod
    def _strip_local_path(cls, value: str | None) -> str | None:
        if value is None:
            return None
        stripped = value.strip()
        return stripped or None


class ModelSpec(BaseModel):
    family: ModelFamily | None = None
    name: str | None = None
    pretrained: bool = True
    checkpoint: str | None = None

    @field_validator("name")
    @classmethod
    def _normalize_model_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip().lower().replace("++", "pp").replace("v", "v")
        aliases = {
            "yolo26n": "yolo26",
            "yolov26": "yolo26",
            "yolov26n": "yolo26",
            "yolo11n": "yolo11",
            "yolov11n": "yolov11",
            "yolov11": "yolov11",
            "siamfc++": "siamfcpp",
            "unet++": "unetpp",
            "u-net": "unet",
            "u-net++": "unetpp",
        }
        normalized = aliases.get(normalized, normalized)
        if normalized not in MODEL_CATALOG:
            raise ValueError(f"unsupported model: {value}")
        return normalized

    @field_validator("checkpoint")
    @classmethod
    def _strip_checkpoint(cls, value: str | None) -> str | None:
        if value is None:
            return None
        stripped = value.strip()
        if not stripped:
            return None
        yolo_pattern = (
            r"(?:yolov5[nslmx]u?|yolov8[nslmx]|yolo11[nslmx]|yolo26[nslm])(?:-seg)?\.pt"
        )
        classify_pattern = r"resnet50|resnet18|alexnet|mobilenet"
        if not re.fullmatch(
            f"{yolo_pattern}|{classify_pattern}", stripped, flags=re.IGNORECASE
        ):
            raise ValueError(
                "checkpoint must be a supported model-market weight filename"
            )
        return stripped


class TrainConfig(BaseModel):
    epochs: int = Field(default=50, ge=1, le=1000)
    batch: BatchSize = "auto"
    imgsz: int = Field(default=640, ge=32, le=4096)
    optimizer: str = "adamw"
    lr: float = Field(default=0.001, gt=0, le=1)
    workers: int = Field(default=4, ge=0, le=128)
    seed: int = Field(default=42, ge=0)

    @field_validator("batch")
    @classmethod
    def _validate_batch(cls, value: BatchSize) -> BatchSize:
        if isinstance(value, int) and value < 1:
            raise ValueError("batch must be a positive integer or 'auto'")
        return value

    @field_validator("optimizer")
    @classmethod
    def _strip_optimizer(cls, value: str) -> str:
        value = value.strip().lower()
        if not value:
            raise ValueError("optimizer cannot be empty")
        return value


class DistillConfig(BaseModel):
    enabled: bool = False
    teacher_model: str | None = None
    alpha: float | None = Field(default=None, ge=0, le=1)
    temperature: float | None = Field(default=None, gt=0, le=50)


class PruneConfig(BaseModel):
    enabled: bool = False
    method: PruneMethod = "magnitude"
    ratio: float = Field(default=0.2, ge=0, lt=1)
    finetune_epochs: int = Field(default=5, ge=0, le=500)


class QuantizeConfig(BaseModel):
    enabled: bool = False
    method: QuantizeMethod = "fp16"
    backend: QuantizeBackend = "torch"


class CompressionConfig(BaseModel):
    distill: DistillConfig = Field(default_factory=DistillConfig)
    prune: PruneConfig = Field(default_factory=PruneConfig)
    quantize: QuantizeConfig = Field(default_factory=QuantizeConfig)


class ComputeConfig(BaseModel):
    provider: ComputeProviderName = "local_docker"
    profile_id: str | None = None
    max_budget: float | None = Field(default=None, ge=0)
    max_hours: float | None = Field(default=None, gt=0)
    gpu_type: str | None = None
    image_id: str | None = None
    image_label: str | None = None


class ExportConfig(BaseModel):
    formats: list[ExportFormat] = Field(default_factory=lambda: ["onnx"])
    benchmark: bool = True

    @field_validator("formats")
    @classmethod
    def _dedupe_formats(cls, value: list[ExportFormat]) -> list[ExportFormat]:
        if not value:
            raise ValueError("export.formats cannot be empty")
        return list(dict.fromkeys(value))


class TaskSpec(BaseModel):
    task_type: TaskType = "detect"
    execution_mode: ExecutionMode | None = None
    # Same value is sent to baseline/candidate deployments for A/B comparison.
    experiment_id: str | None = Field(default=None, max_length=128)
    dataset: DatasetSpec = Field(default_factory=DatasetSpec)
    model: ModelSpec = Field(default_factory=ModelSpec)
    train: TrainConfig = Field(default_factory=TrainConfig)
    compression: CompressionConfig = Field(default_factory=CompressionConfig)
    compute: ComputeConfig = Field(default_factory=ComputeConfig)
    export: ExportConfig = Field(default_factory=ExportConfig)

    @field_validator("experiment_id")
    @classmethod
    def _normalize_experiment_id(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        return value or None

    @model_validator(mode="after")
    def _apply_task_defaults_and_validate(self) -> "TaskSpec":
        if self.execution_mode is None:
            self.execution_mode = (
                "cloud"
                if self.compute.provider in CLOUD_EXECUTION_PROVIDERS
                else "local"
            )
        allowed_providers = (
            LOCAL_EXECUTION_PROVIDERS
            if self.execution_mode == "local"
            else CLOUD_EXECUTION_PROVIDERS
        )
        if self.compute.provider not in allowed_providers:
            raise ValueError(
                f"compute.provider {self.compute.provider} is incompatible with "
                f"execution_mode {self.execution_mode}"
            )
        defaults = TASK_DEFAULTS[self.task_type]
        if self.dataset.format is None:
            self.dataset.format = defaults["format"]  # type: ignore[assignment]
        if self.model.name is None:
            self.model.name = defaults["model"]

        model_meta = MODEL_CATALOG[self.model.name]
        if self.model.family is None:
            self.model.family = model_meta["family"]  # type: ignore[assignment]

        allowed_tasks = set(model_meta["tasks"])  # type: ignore[arg-type]
        if self.task_type not in allowed_tasks:
            raise ValueError(
                f"model {model_meta['label']} does not support task {self.task_type}"
            )

        allowed_formats = TASK_DATASET_FORMATS[self.task_type]
        if self.dataset.format not in allowed_formats:
            raise ValueError(
                f"dataset format {self.dataset.format} is not valid for {self.task_type}"
            )

        if self.export.formats and "ascend_om" in self.export.formats:
            self.export.formats = list(dict.fromkeys(["onnx", *self.export.formats]))

        if self.compression.quantize.enabled:
            method = self.compression.quantize.method
            backend = self.compression.quantize.backend
            if backend == "ascend" and method not in {"fp16", "int8_ptq"}:
                raise ValueError("Ascend quantization supports fp16 or int8_ptq first")

        return self
