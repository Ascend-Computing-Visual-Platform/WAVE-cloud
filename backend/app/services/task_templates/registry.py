from __future__ import annotations

from copy import deepcopy

from app.schemas.task_spec import MODEL_CATALOG, TASK_DEFAULTS


def _model(name: str) -> dict:
    meta = MODEL_CATALOG[name]
    return {
        "name": name,
        "label": meta["label"],
        "family": meta["family"],
        "tasks": meta["tasks"],
        "pretrained": True,
    }


_TEMPLATES: dict[str, dict] = {
    "classify": {
        "task_type": "classify",
        "label": "图像分类",
        "description": "ImageFolder 数据集上的 AlexNet / ResNet50 快速分类训练。",
        "dataset_formats": ["imagefolder"],
        "recommended_models": [_model("alexnet"), _model("resnet50")],
        "default_model": TASK_DEFAULTS["classify"]["model"],
        "default_train": {
            "epochs": 30,
            "batch": "auto",
            "imgsz": 224,
            "optimizer": "adamw",
            "lr": 0.001,
            "workers": 4,
            "seed": 42,
        },
        "compression_strategies": ["distillation", "pruning", "quantization"],
        "export_formats": ["torchscript", "onnx", "tensorrt", "ascend_om"],
        "form_fields": ["dataset", "model", "train", "compression", "compute"],
    },
    "detect": {
        "task_type": "detect",
        "label": "目标检测",
        "description": "YOLO/COCO 检测任务，首期面向无人机数据和 YOLO 目录校验。",
        "dataset_formats": ["yolo", "coco"],
        "recommended_models": [
            _model("yolov5"),
            _model("yolov8"),
            _model("yolov11"),
            _model("yolo26"),
        ],
        "default_model": TASK_DEFAULTS["detect"]["model"],
        "default_train": {
            "epochs": 50,
            "batch": "auto",
            "imgsz": 640,
            "optimizer": "adamw",
            "lr": 0.001,
            "workers": 4,
            "seed": 42,
        },
        "compression_strategies": ["distillation", "pruning", "quantization"],
        "export_formats": ["onnx", "tensorrt", "ascend_om"],
        "form_fields": ["dataset", "model", "train", "compression", "compute"],
    },
    "track": {
        "task_type": "track",
        "label": "目标跟踪",
        "description": "MOT/视频跟踪任务，支持 SiamFC++ 与 ByteTrack 初期模板。",
        "dataset_formats": ["mot", "yolo"],
        "recommended_models": [_model("siamfcpp"), _model("bytetrack")],
        "default_model": TASK_DEFAULTS["track"]["model"],
        "default_train": {
            "epochs": 30,
            "batch": "auto",
            "imgsz": 640,
            "optimizer": "adamw",
            "lr": 0.0005,
            "workers": 4,
            "seed": 42,
        },
        "compression_strategies": ["quantization"],
        "export_formats": ["onnx", "tensorrt"],
        "form_fields": ["dataset", "model", "train", "compute"],
    },
    "segment": {
        "task_type": "segment",
        "label": "图像分割",
        "description": "掩膜对/COCO-seg/YOLO-seg/UNET 分割任务，覆盖 UNET 与 UNET++。",
        "dataset_formats": ["mask-pairs", "coco-seg", "coco", "yolo"],
        "recommended_models": [
            _model("yolov8"),
            _model("yolov11"),
            _model("unet"),
            _model("unetpp"),
        ],
        "default_model": TASK_DEFAULTS["segment"]["model"],
        "default_train": {
            "epochs": 60,
            "batch": "auto",
            "imgsz": 512,
            "optimizer": "adamw",
            "lr": 0.0008,
            "workers": 4,
            "seed": 42,
        },
        "compression_strategies": ["distillation", "pruning", "quantization"],
        "export_formats": ["torchscript", "onnx", "tensorrt", "ascend_om"],
        "form_fields": ["dataset", "model", "train", "compression", "compute"],
    },
}


def list_task_templates() -> list[dict]:
    return [
        deepcopy(_TEMPLATES[key]) for key in ("classify", "detect", "track", "segment")
    ]


def get_task_template(task_type: str) -> dict | None:
    template = _TEMPLATES.get(task_type)
    return deepcopy(template) if template else None
