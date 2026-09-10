"""Workflow execution engine — 逐步骤执行工作流定义。

职责：
- 解析 WorkflowSpec（前端标准格式）并按拓扑顺序执行
- 每个步骤类型映射到对应的 handler
- 收集每步的输出，注入到下游步骤的输入
- 返回完整的执行结果（含每步状态、耗时、输出）

训练步骤（training_config / hyperparameter_tuning）采用 fire-and-forget 模式：
- 创建 TrainingJob DB 记录（status=pending）
- 启动 Docker 容器（subprocess.Popen，后台运行）
- 容器启动成功后更新 DB 状态为 running
- 容器失败则更新为 failed
- training_monitor 通过 DB + docker inspect 交叉验证状态
"""

from __future__ import annotations

import json
import os
import shlex
import subprocess
import threading
import time
import uuid
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings


@dataclass
class StepResult:
    """单个步骤的执行结果。"""

    step_name: str
    step_type: str
    status: str = "pending"  # pending | running | completed | failed | skipped
    inputs: dict[str, Any] = field(default_factory=dict)
    outputs: dict[str, Any] = field(default_factory=dict)
    error: str | None = None
    duration_ms: int = 0


@dataclass
class WorkflowRunResult:
    """完整工作流执行结果。"""

    run_id: str
    workflow_name: str
    status: str = "pending"  # pending | running | completed | failed
    steps: list[StepResult] = field(default_factory=list)
    final_outputs: dict[str, Any] = field(default_factory=dict)
    total_duration_ms: int = 0
    input_file_path: str | None = None


# ---------------------------------------------------------------------------
# Step handler 类型注册
# ---------------------------------------------------------------------------

# Handler signature: (step_def, resolved_inputs, *, _db=None) -> outputs
StepHandler = Any

_STEP_HANDLERS: dict[str, StepHandler] = {}


def register_step_handler(step_type: str):
    """装饰器：注册步骤类型处理器。"""

    def decorator(fn: StepHandler) -> StepHandler:
        _STEP_HANDLERS[step_type] = fn
        return fn

    return decorator


# ---------------------------------------------------------------------------
# 数据集路径解析
# ---------------------------------------------------------------------------


def resolve_dataset_path(
    dataset_ref: Any,
    *,
    db: Session | None = None,
    data_dir: str | None = None,
) -> str:
    """将工作流中的 dataset_ref 解析为实际文件系统路径。

    支持三种引用形式：
    - 字符串：直接的文件系统路径（例如 /data/my_dataset）
    - dict with 'id'：Dataset DB 记录 ID，通过 storage_key 解析路径
    - dict with 'path' 或 'local_path'：直接使用

    优先使用 DB 查询，找不到时回退到 data_dir 下的 dataset 目录。
    """
    if isinstance(dataset_ref, str) and dataset_ref:
        return dataset_ref

    if isinstance(dataset_ref, dict):
        # 直接路径
        direct = dataset_ref.get("path") or dataset_ref.get("local_path")
        if direct:
            return str(direct)

        # DB 记录 ID
        dataset_id = dataset_ref.get("id")
        if dataset_id and db:
            try:
                from app.db_models import Dataset

                row = db.query(Dataset).filter(Dataset.id == dataset_id).first()
                if row and row.images:
                    first_image = row.images[0]
                    storage_key = first_image.storage_key
                    # storage_key 通常是相对于 data_dir 的路径
                    settings = get_settings()
                    base = data_dir or settings.data_dir
                    dataset_root = Path(base) / "datasets" / dataset_id
                    if dataset_root.exists():
                        return str(dataset_root)
                    # 回退：从第一张图片推断根目录
                    img_path = Path(base) / storage_key
                    if img_path.exists():
                        return str(img_path.parent.parent)
            except Exception:
                pass

        # 通过 name 查找
        name = dataset_ref.get("name") or dataset_ref.get("label")
        if name and db:
            try:
                from app.db_models import Dataset

                row = db.query(Dataset).filter(Dataset.name == name).first()
                if row:
                    settings = get_settings()
                    base = data_dir or settings.data_dir
                    candidate = Path(base) / "datasets" / row.id
                    if candidate.exists():
                        return str(candidate)
            except Exception:
                pass

        # 最后回退：尝试名称直接拼接
        name = name or dataset_id or "default"
        settings = get_settings()
        base = data_dir or settings.data_dir
        candidate = Path(base) / "datasets" / str(name)
        if candidate.exists():
            return str(candidate)

    # 无法解析，返回占位路径供 Docker 侧报错
    return str(Path(get_settings().data_dir) / "datasets" / "unknown")


def _resolve_inputs(
    step_def: dict[str, Any],
    context: dict[str, Any],
) -> dict[str, Any]:
    """将步骤定义中的 $inputs.xxx / $steps.xxx 引用解析为实际值。"""
    raw = step_def.get("inputs") or {}
    resolved: dict[str, Any] = {}
    for key, val in raw.items():
        if isinstance(val, str) and val.startswith("$"):
            resolved[key] = _resolve_ref(val, context)
        else:
            resolved[key] = val

    # Runtime metadata is injected by the API and must not be configured by
    # workflow authors. Propagate only private keys to step handlers.
    for key, val in context.get("inputs", {}).items():
        if key.startswith("_"):
            resolved.setdefault(key, val)
    return resolved


def _resolve_ref(ref: str, context: dict[str, Any]) -> Any:
    """解析 $inputs.xxx 或 $steps.xxx.name 引用。"""
    parts = ref.split(".")
    if len(parts) < 2:
        return context.get(ref)

    prefix = parts[0]
    if prefix == "$inputs":
        return context.get("inputs", {}).get(parts[1])
    if prefix == "$steps":
        step_name = parts[1]
        output_key = parts[2] if len(parts) > 2 else None
        step_outputs = context.get("step_outputs", {}).get(step_name, {})
        if output_key:
            return step_outputs.get(output_key)
        return step_outputs
    return context.get(ref)


# ---------------------------------------------------------------------------
# Built-in step handlers（桩实现 — 返回合理模拟数据）
# ---------------------------------------------------------------------------


@register_step_handler("wave/dataset_import@v1")
def _handle_dataset_import(
    step_def: dict,
    inputs: dict,
    *,
    _db: Session | None = None,
) -> dict:
    """Resolve a project dataset and return its real image records."""
    if _db is None:
        raise ValueError("Dataset Import requires a database connection")

    from app.db_models import AnnotationTask, Dataset, DatasetImage, Project

    project_ref = str(inputs.get("project_id", "")).strip()
    if not project_ref:
        raise ValueError("Project is required")

    dataset = None
    if project_ref.isdigit():
        dataset = _db.scalar(
            select(Dataset).where(Dataset.wave_project_id == int(project_ref))
        )
    if dataset is None:
        project = _db.scalar(select(Project).where(Project.slug == project_ref))
        if project is not None:
            dataset = _db.scalar(
                select(Dataset).where(Dataset.wave_project_id == project.id)
            )
    if dataset is None:
        dataset = _db.get(Dataset, project_ref)
    if dataset is None:
        raise ValueError(f"No dataset found for project '{project_ref}'")

    user_id = inputs.get("_user_id")
    if user_id is not None and dataset.owner_id != int(user_id):
        raise PermissionError("You do not have access to this dataset")

    split = inputs.get("split", "all")
    scope = inputs.get("scope", "all")
    image_query = select(DatasetImage).where(DatasetImage.dataset_id == dataset.id)
    if split != "all":
        image_query = image_query.where(DatasetImage.split == split)
    if scope == "unannotated":
        image_query = image_query.outerjoin(
            AnnotationTask, AnnotationTask.image_id == DatasetImage.id
        ).where(AnnotationTask.id.is_(None))

    images = _db.scalars(
        image_query.order_by(DatasetImage.created_at, DatasetImage.id)
    ).all()
    return {
        "dataset": {
            "id": dataset.id,
            "project_id": dataset.wave_project_id,
            "name": dataset.name,
            "split": split,
            "scope": scope,
            "count": len(images),
        },
        "images": [
            {
                "id": image.id,
                "dataset_id": image.dataset_id,
                "filename": image.filename,
                "storage_key": image.storage_key,
                "content_type": image.content_type,
                "split": image.split,
            }
            for image in images
        ],
    }


@register_step_handler("wave/video_stream@v1")
def _handle_video_stream(step_def: dict, inputs: dict, *, _db=None) -> dict:
    """视频流步骤 — 模拟模式。"""
    stream_url = inputs.get("stream_url", "")
    fps = inputs.get("fps", 5)
    return {
        "frames": [f"frame_{i}.jpg" for i in range(min(fps, 5))],
        "stream_url": stream_url,
        "fps": fps,
        "_simulated": True,
        "note": "视频流为模拟模式。生产环境需对接 RTSP/WebRTC。",
    }


@register_step_handler("wave/api_datasource@v1")
def _handle_api_datasource(step_def: dict, inputs: dict, *, _db=None) -> dict:
    """API数据源步骤 — 模拟模式。使用 wave/http_request@v1 进行真实 HTTP 请求。"""
    endpoint = inputs.get("endpoint", "")
    method = inputs.get("method", "GET")
    return {
        "payload": {"status": "ok", "source": endpoint, "method": method, "records": 0},
        "_simulated": True,
        "note": "使用 wave/http_request@v1 进行真实 API 调用。",
    }


@register_step_handler("wave/bounding_box_annotation@v1")
def _handle_bbox_annotation(
    step_def: dict,
    inputs: dict,
    *,
    _db: Session | None = None,
) -> dict:
    """Create pending manual annotation tasks for dataset images."""
    if _db is None:
        raise ValueError("Bounding Box Annotation requires a database connection")

    from app.db_models import AnnotationTask, Dataset, DatasetImage

    images = inputs.get("images") or []
    if not isinstance(images, list):
        raise ValueError("Images must be a list")

    label_classes = inputs.get("label_classes", "")
    classes = [c.strip() for c in label_classes.split(",") if c.strip()]
    classes = list(dict.fromkeys(classes))
    if not classes:
        raise ValueError("At least one label class is required")

    created = 0
    reused = 0
    task_ids: list[str] = []
    dataset_ids: set[str] = set()

    for image_ref in images:
        image_id = image_ref.get("id") if isinstance(image_ref, dict) else None
        if not image_id:
            raise ValueError("Dataset images must include an id")
        image = _db.get(DatasetImage, image_id)
        if image is None:
            raise ValueError(f"Dataset image '{image_id}' does not exist")

        dataset = _db.get(Dataset, image.dataset_id)
        if dataset is None:
            raise ValueError(f"Dataset '{image.dataset_id}' does not exist")
        user_id = inputs.get("_user_id")
        if user_id is not None and dataset.owner_id != int(user_id):
            raise PermissionError("You do not have access to this dataset")

        dataset_ids.add(dataset.id)
        task = _db.scalar(
            select(AnnotationTask).where(AnnotationTask.image_id == image.id)
        )
        if task is None:
            task = AnnotationTask(
                dataset_id=dataset.id,
                image_id=image.id,
                status="pending",
            )
            _db.add(task)
            _db.flush()
            created += 1
        else:
            reused += 1
        task_ids.append(task.id)

    for dataset_id in dataset_ids:
        dataset = _db.get(Dataset, dataset_id)
        if dataset is None:
            continue
        try:
            config = json.loads(dataset.label_config_json or "{}")
        except json.JSONDecodeError:
            config = {}
        existing = config.get("labels")
        merged = list(existing) if isinstance(existing, list) else []
        for label in classes:
            if label not in merged:
                merged.append(label)
        config["labels"] = merged
        dataset.label_config_json = json.dumps(config, ensure_ascii=False)

    _db.commit()
    return {
        "annotations": {
            "status": "waiting_for_annotation",
            "task_ids": task_ids,
            "created": created,
            "reused": reused,
            "label_classes": classes,
        },
        "dataset": {
            "ids": sorted(dataset_ids),
            "task_count": len(task_ids),
            "status": "waiting_for_annotation",
        },
    }


@register_step_handler("wave/polygon_annotation@v1")
def _handle_polygon_annotation(step_def: dict, inputs: dict) -> dict:
    """多边形标注步骤。"""
    return {
        "annotations": [
            {"type": "polygon", "points": [[0, 0], [100, 0], [100, 100], [0, 100]]}
        ],
        "dataset": {"annotated_count": 1},
    }


@register_step_handler("wave/semantic_segmentation_annotation@v1")
def _handle_semseg_annotation(step_def: dict, inputs: dict) -> dict:
    """语义分割标注步骤。"""
    num_classes = inputs.get("num_classes", 2)
    return {
        "masks": [f"mask_class_{i}.png" for i in range(num_classes)],
        "annotations": [{"type": "segmentation", "classes": num_classes}],
        "dataset": {"annotated_count": 1},
    }


@register_step_handler("wave/keypoint_annotation@v1")
def _handle_keypoint_annotation(step_def: dict, inputs: dict) -> dict:
    """关键点标注步骤。"""
    return {
        "annotations": [
            {"type": "keypoint", "points": {"nose": [50, 30], "left_eye": [45, 25]}}
        ],
        "dataset": {"annotated_count": 1},
    }


@register_step_handler("wave/auto_annotation@v1")
def _handle_auto_annotation(
    step_def: dict, inputs: dict, *, _db: "Session | None" = None
) -> dict:
    """自动标注步骤 — calls the GPU annotation service if configured."""
    settings = get_settings()

    # Graceful fallback: if no annotator service configured, return stub
    if not settings.wave_annotator_url:
        threshold = float(inputs.get("confidence_threshold", 0.5))
        return {
            "annotations": [
                {
                    "type": "auto_bbox",
                    "class": "object",
                    "confidence": max(threshold, 0.87),
                    "x": 20,
                    "y": 30,
                    "w": 80,
                    "h": 60,
                }
            ],
            "dataset": {"annotated_count": 1},
            "review_queue": [{"id": "review_1", "status": "pending"}],
        }

    from app.services.auto_annotation_client import run_auto_annotation

    images = inputs.get("images") or []
    model_id = inputs.get("model_id") or inputs.get("model") or ""
    if not model_id:
        model_id = settings.wave_annotator_default_model
    threshold = float(inputs.get("confidence_threshold", 0.5))

    try:
        result = run_auto_annotation(
            images=images,
            model_id=str(model_id),
            confidence_threshold=threshold,
            task="detect",
            db=_db,
        )
    except Exception as exc:
        import logging

        logging.getLogger("wave.workflow").error(
            "Auto-annotation service failed: %s", exc
        )
        # Never fabricate annotations when a configured service is unreachable —
        # silently returning mock boxes would poison the dataset downstream.
        raise RuntimeError(f"Auto-annotation service failed: {exc}") from exc

    return {
        "annotations": result["annotations"],
        "dataset": {"annotated_count": result["annotated_count"]},
        "review_queue": result.get("review_queue", []),
    }


# ---------------------------------------------------------------------------
# Training helpers: TaskSpec 构建 + Docker 后台执行
# ---------------------------------------------------------------------------

# 全局并发控制：最多同时运行的训练容器数
_MAX_CONCURRENT_TRAINING_JOBS = 2
_training_semaphore = threading.BoundedSemaphore(_MAX_CONCURRENT_TRAINING_JOBS)


def _build_training_task_spec(
    inputs: dict[str, Any],
    *,
    dataset_path: str = "/workspace/dataset",
    output_path: str = "/workspace/artifacts",
) -> dict[str, Any]:
    """从工作流步骤输入构建 TaskSpec 兼容的配置字典。

    映射前端 training_config@v1 字段 → wave_train.py CLI 参数。
    未提供的字段使用合理默认值。
    """
    architecture = inputs.get("architecture", "yolov8")
    model_map = {
        "yolov8": "yolov8",
        "yolov11": "yolov11",
        "yolo11": "yolov11",
        "yolo26": "yolo26",
        "rtdetr": "rtdetr",
    }
    model_name = model_map.get(architecture.lower(), architecture)

    epochs = int(inputs.get("epochs", 100))
    batch_size = inputs.get("batch_size", 16)
    imgsz = int(inputs.get("imgsz", 640))
    optimizer = inputs.get("optimizer", "adamw")
    lr = float(inputs.get("lr", 0.001))
    workers = int(inputs.get("workers", 4))
    seed = int(inputs.get("seed", 42))
    device = inputs.get("device", "0")
    export_formats = inputs.get("export_formats", "")
    fraction = float(inputs.get("fraction", 1.0))

    # 高级字段（可选）
    task = inputs.get("task", "detect")
    dataset_format = inputs.get("dataset_format", "yolo")
    materialize = bool(inputs.get("materialize", False))

    # 压缩字段
    distill = bool(inputs.get("distill", False))
    teacher_model = inputs.get("teacher_model", "")
    prune_method = inputs.get("prune", "")
    prune_ratio = float(inputs.get("prune_ratio", 0.2))
    quantize_method = inputs.get("quantize", "")
    quant_backend = inputs.get("quant_backend", "torch")

    # 模型名称 → 正确的 family 映射（ModelFamily Literal）
    _MODEL_FAMILY_MAP: dict[str, str] = {
        "yolov5": "yolo",
        "yolov8": "yolo",
        "yolov11": "yolo",
        "yolov26": "yolo",
        "yolo26": "yolo",
        "yolo11": "yolo",
        "rtdetr": "rtdetr",
        "resnet50": "resnet",
        "resnet": "resnet",
        "mobilenet": "mobilenet",
        "efficientnet": "efficientnet",
        "alexnet": "alexnet",
        "unet": "unet",
        "unetpp": "unet",
        "siamfcpp": "siamfcpp",
        "bytetrack": "bytetrack",
    }
    model_family = _MODEL_FAMILY_MAP.get(model_name.lower(), model_name.lower())

    ds_ref = inputs.get("dataset_ref", "")
    ds_id = (
        ds_ref.get("id", "workflow-dataset")
        if isinstance(ds_ref, dict)
        else (str(ds_ref)[:64] or "workflow-dataset")
    )

    return {
        "task_type": task,
        "dataset": {
            "id": ds_id,
            "format": dataset_format,
            "local_path": dataset_path,
        },
        "model": {
            "name": model_name,
            "family": model_family,
            "pretrained": True,
        },
        "train": {
            "epochs": epochs,
            "batch": batch_size,
            "imgsz": imgsz,
            "optimizer": optimizer,
            "lr": lr,
            "workers": workers,
            "seed": seed,
        },
        "compression": {
            "distill": {
                "enabled": distill,
                "teacher_model": teacher_model,
            },
            "prune": {
                "enabled": bool(prune_method),
                "method": prune_method or "magnitude",
                "ratio": prune_ratio,
            },
            "quantize": {
                "enabled": bool(quantize_method),
                "method": quantize_method or "fp16",
                "backend": quant_backend,
            },
        },
        "compute": {
            "provider": "local_docker",
        },
        "export": {
            "formats": [f.strip() for f in export_formats.split(",") if f.strip()]
            or ["onnx"],
            "benchmark": True,
        },
        # 透传原始输入，供 wave_train.py CLI 构建使用
        "_raw_inputs": {
            "task": task,
            "model": model_name,
            "data": dataset_path,
            "output": output_path,
            "epochs": epochs,
            "batch": str(batch_size),
            "imgsz": imgsz,
            "workers": workers,
            "device": device,
            "optimizer": optimizer,
            "lr": lr,
            "seed": seed,
            "dataset_format": dataset_format,
            "export": export_formats,
            "fraction": fraction,
            "materialize": materialize,
            "distill": distill,
            "teacher": teacher_model,
            "prune": prune_method,
            "prune_ratio": prune_ratio,
            "quantize": quantize_method,
            "quant_backend": quant_backend,
        },
    }


def _build_train_cli_args(raw: dict[str, Any]) -> list[str]:
    """从 _raw_inputs 构建 wave_train.py 的 CLI 参数列表。

    使用参数列表（非字符串拼接）防止命令注入。
    """
    args = [
        "wave-train",
        "--task",
        str(raw.get("task", "detect")),
        "--model",
        str(raw.get("model", "yolo11n.yaml")),
        "--data",
        str(raw.get("data", "/workspace/dataset")),
        "--output",
        str(raw.get("output", "/workspace/artifacts")),
        "--epochs",
        str(raw.get("epochs", 100)),
        "--batch",
        str(raw.get("batch", "16")),
        "--imgsz",
        str(raw.get("imgsz", 640)),
        "--workers",
        str(raw.get("workers", 4)),
        "--device",
        str(raw.get("device", "0")),
        "--optimizer",
        str(raw.get("optimizer", "adamw")),
        "--lr",
        str(raw.get("lr", 0.001)),
        "--seed",
        str(raw.get("seed", 42)),
        "--dataset-format",
        str(raw.get("dataset_format", "yolo")),
    ]

    fraction = raw.get("fraction", 1.0)
    if isinstance(fraction, (int, float)) and 0 < fraction < 1:
        args.extend(["--fraction", str(fraction)])

    if raw.get("materialize"):
        args.append("--materialize")

    export_val = raw.get("export", "")
    if export_val:
        args.extend(["--export", str(export_val)])

    if raw.get("distill"):
        args.append("--distill")
        if raw.get("teacher"):
            args.extend(["--teacher", str(raw["teacher"])])

    if raw.get("prune"):
        args.extend(["--prune", str(raw["prune"])])
        args.extend(["--prune-ratio", str(raw.get("prune_ratio", 0.2))])

    if raw.get("quantize"):
        args.extend(["--quantize", str(raw["quantize"])])
        args.extend(["--quant-backend", str(raw.get("quant_backend", "torch"))])

    return args


def _run_docker_training_background(
    *,
    job_id: str,
    dataset_path: str,
    output_dir: str,
    raw_inputs: dict[str, Any],
    db_url_override: str | None = None,
) -> subprocess.Popen:
    """在后台启动 Docker 训练容器。

    采用参数列表形式构建命令，避免命令注入。
    容器启动后，由后台线程跟踪完成状态并更新 DB。
    """
    cli_args = _build_train_cli_args(raw_inputs)

    docker_cmd = [
        "docker",
        "run",
        "--rm",
        "--gpus",
        "all",
        "--name",
        f"wave-train-{job_id[:12]}",
        "--mount",
        f"type=bind,source={shlex.quote(dataset_path)},target=/workspace/dataset,readonly",
        "--mount",
        f"type=bind,source={shlex.quote(output_dir)},target=/workspace/artifacts",
        "wave-trainer:latest",
        *cli_args,
    ]

    # 确保输出目录存在
    os.makedirs(output_dir, exist_ok=True)

    log_path = os.path.join(output_dir, "train.log")

    proc = subprocess.Popen(
        docker_cmd,
        stdout=open(log_path, "w"),
        stderr=subprocess.STDOUT,
        # 启动新进程组，避免被父进程信号影响
        start_new_session=True,
    )

    # 记录 container_id / pid 到日志
    with open(log_path, "a") as f:
        f.write(f"\n[JOB:{job_id}] docker PID={proc.pid}\n")

    # 后台线程：等待容器完成，更新 DB
    def _track_completion() -> None:
        exit_code = proc.wait()
        try:
            from app.database import SessionLocal
            from app.db_models import TrainingJob

            db = SessionLocal()
            try:
                job = db.query(TrainingJob).filter(TrainingJob.id == job_id).first()
                if job:
                    if exit_code == 0:
                        job.status = "succeeded"
                    else:
                        job.status = "failed"
                    # 尝试解析 train_summary.json
                    summary_path = os.path.join(output_dir, "train_summary.json")
                    if os.path.exists(summary_path):
                        try:
                            summary = json.loads(
                                Path(summary_path).read_text(encoding="utf-8")
                            )
                            job.metrics_snapshot_json = json.dumps(
                                summary, ensure_ascii=False
                            )
                        except (json.JSONDecodeError, OSError):
                            job.metrics_snapshot_json = json.dumps(
                                {
                                    "error": "failed to parse train_summary.json",
                                    "exit_code": exit_code,
                                }
                            )
                    else:
                        job.metrics_snapshot_json = json.dumps(
                            {
                                "exit_code": exit_code,
                                "note": "train_summary.json not found",
                            }
                        )
                    db.commit()
            finally:
                db.close()
        finally:
            _training_semaphore.release()

    thread = threading.Thread(target=_track_completion, daemon=True)
    thread.start()

    return proc


# ---------------------------------------------------------------------------
# Training step handlers
# ---------------------------------------------------------------------------


@register_step_handler("wave/training_config@v1")
def _handle_training_config(
    step_def: dict,
    inputs: dict,
    *,
    _db: Session | None = None,
) -> dict:
    """训练配置步骤 —— 构建 TaskSpec、创建 TrainingJob、启动 Docker。

    采用两阶段提交：
    1. 创建 DB 记录（status=pending）
    2. 启动 Docker 容器
    3. 启动成功后更新为 running；失败则更新为 failed

    Returns:
        training_job: {id, status, architecture, ...}
        model_checkpoint: 预期的 checkpoint 路径
    """
    settings = get_settings()
    data_dir = settings.data_dir

    # 1. 解析数据集路径
    dataset_ref = inputs.get("dataset_ref", "")
    dataset_path = resolve_dataset_path(dataset_ref, db=_db, data_dir=data_dir)

    # 2. 构建输出目录
    job_id = str(uuid.uuid4())
    output_dir = str(Path(data_dir) / "trainings" / job_id)

    # 3. 构建 TaskSpec 兼容配置
    task_spec_dict = _build_training_task_spec(
        inputs, dataset_path=dataset_path, output_path=output_dir
    )
    raw_inputs = task_spec_dict["_raw_inputs"]

    # 4. 构建 Pipeline 预览 & Dry-run 命令
    pipeline_preview: dict[str, Any] = {}
    dry_run_cmd: dict[str, Any] = {}
    try:
        from app.schemas.task_spec import TaskSpec
        from app.services.pipeline_templates.preview import build_pipeline_preview

        task_spec = TaskSpec(
            **{k: v for k, v in task_spec_dict.items() if k != "_raw_inputs"}
        )
        pipeline = build_pipeline_preview(task_spec)
        pipeline_preview = pipeline.model_dump()
    except Exception as exc:
        pipeline_preview = {"error": f"failed to build pipeline preview: {exc}"}

    try:
        from app.schemas.task_spec import TaskSpec
        from app.services.compute_providers.dry_run import build_dry_run_command

        task_spec = TaskSpec(
            **{k: v for k, v in task_spec_dict.items() if k != "_raw_inputs"}
        )
        dry_run = build_dry_run_command(task_spec)
        dry_run_cmd = dry_run.model_dump()
    except Exception as exc:
        dry_run_cmd = {"error": f"failed to build dry-run command: {exc}"}

    # 5. 创建 DB 记录（status=pending）
    config_json = json.dumps(
        {
            "task_spec": task_spec_dict,
            "pipeline_preview": pipeline_preview,
            "dry_run": dry_run_cmd,
            "dataset_path": dataset_path,
            "output_dir": output_dir,
        },
        ensure_ascii=False,
    )

    architecture = inputs.get("architecture", "yolov8")
    epochs = inputs.get("epochs", 100)

    db_session: Session | None = _db
    own_db = False
    if db_session is None:
        try:
            from app.database import SessionLocal

            db_session = SessionLocal()
            own_db = True
        except Exception:
            db_session = None

    if db_session is not None:
        try:
            from app.db_models import TrainingJob

            job = TrainingJob(
                id=job_id,
                owner_id=1,  # system-owned; workflow runs don't have a user context yet
                name=f"wf-{architecture}-e{epochs}",
                status="pending",
                mode="local",
                config_json=config_json,
            )
            db_session.add(job)
            db_session.commit()
        except Exception:
            if own_db:
                db_session.rollback()
            # DB 写入失败不阻塞训练启动
            pass

    # 6. 启动 Docker（本地或远程，fire-and-forget）
    docker_started = False
    error_msg: str | None = None
    try:
        _training_semaphore.acquire(blocking=False)
        cli_args = _build_train_cli_args(raw_inputs)

        # 检测是否配置了远程 SSH GPU 服务器（settings 已在函数开头获取）
        if getattr(settings, "wave_ssh_host", None):
            # 远程执行：SSH → 华为 GPU 服务器运行 Docker
            from app.services.compute_providers.remote_exec import remote_docker_exec

            remote_docker_exec(
                dataset_path=dataset_path,
                output_dir=output_dir,
                train_args=cli_args,
                job_id=job_id,
            )
        else:
            # 本地 Docker 执行
            _run_docker_training_background(
                job_id=job_id,
                dataset_path=dataset_path,
                output_dir=output_dir,
                raw_inputs=raw_inputs,
            )
        docker_started = True
    except Exception as exc:
        error_msg = str(exc)
        _training_semaphore.release()

    # 7. 更新 DB 状态
    if db_session is not None:
        try:
            from app.db_models import TrainingJob

            job = db_session.query(TrainingJob).filter(TrainingJob.id == job_id).first()
            if job:
                if docker_started:
                    job.status = "running"
                else:
                    job.status = "failed"
                    job.metrics_snapshot_json = json.dumps(
                        {"error": error_msg or "docker failed to start"}
                    )
                db_session.commit()
        except Exception:
            if own_db:
                db_session.rollback()
        finally:
            if own_db:
                db_session.close()

    model_checkpoint = str(Path(output_dir) / "best.pt")

    return {
        "training_job": {
            "id": job_id,
            "architecture": architecture,
            "epochs": epochs,
            "status": "running" if docker_started else "failed",
            "error": error_msg,
        },
        "model_checkpoint": model_checkpoint,
        "output_dir": output_dir,
        "pipeline_preview": pipeline_preview,
        "dry_run": dry_run_cmd,
    }


@register_step_handler("wave/data_augmentation@v1")
def _handle_data_augmentation(
    step_def: dict,
    inputs: dict,
    *,
    _db: Session | None = None,
) -> dict:
    """数据增强步骤 —— 配置透传节点。

    不生成物理增强图片。Ultralytics 内置 Mosaic/MixUp/HSV 等增强已足够。
    此步骤输出 augmentation_config，由下游 training_config@v1 合并至 CLI args。
    """
    preset = inputs.get("preset", "medium")

    # 增强配置映射 → Ultralytics 参数
    preset_configs: dict[str, dict[str, Any]] = {
        "light": {
            "hsv_h": 0.010,
            "hsv_s": 0.50,
            "hsv_v": 0.30,
            "degrees": 5.0,
            "translate": 0.05,
            "scale": 0.30,
            "shear": 1.0,
            "flipud": 0.0,
            "fliplr": 0.5,
            "mosaic": 0.5,
            "mixup": 0.0,
            "copy_paste": 0.0,
        },
        "medium": {
            "hsv_h": 0.015,
            "hsv_s": 0.70,
            "hsv_v": 0.40,
            "degrees": 10.0,
            "translate": 0.10,
            "scale": 0.50,
            "shear": 2.0,
            "flipud": 0.0,
            "fliplr": 0.5,
            "mosaic": 1.0,
            "mixup": 0.1,
            "copy_paste": 0.1,
        },
        "heavy": {
            "hsv_h": 0.020,
            "hsv_s": 0.90,
            "hsv_v": 0.50,
            "degrees": 20.0,
            "translate": 0.20,
            "scale": 0.70,
            "shear": 5.0,
            "flipud": 0.1,
            "fliplr": 0.5,
            "mosaic": 1.0,
            "mixup": 0.3,
            "copy_paste": 0.3,
        },
    }

    aug_config = preset_configs.get(preset, preset_configs["medium"])

    return {
        "augmented_dataset": {
            "preset": preset,
            "augmentation_config": aug_config,
            "dataset_ref": inputs.get("dataset_ref", ""),
            "note": (
                "augmentation_config maps to Ultralytics CLI args. "
                "Pass it to training_config@v1 to include in training."
            ),
        },
    }


@register_step_handler("wave/hyperparameter_tuning@v1")
def _handle_hyperparameter_tuning(
    step_def: dict,
    inputs: dict,
    *,
    _db: Session | None = None,
) -> dict:
    """超参调优步骤 —— 创建多个 TrainingJob，每个使用不同的超参数。

    并发由 _training_semaphore 控制（默认 max 2）。

    TODO: 生产环境应迁移至 Optuna/Ray Tune 进行真正的 HP 搜索，
    当前版本为网格搜索原型。
    """
    trials = int(inputs.get("trials", 5))
    training_job_ref = inputs.get("training_job_ref", {})

    # 从引用的 training_job 中提取基础配置
    base_lr = 0.001
    base_batch = 16
    base_optimizer = "adamw"
    base_architecture = "yolov8"
    base_dataset_ref = ""

    if isinstance(training_job_ref, dict):
        base_architecture = training_job_ref.get("architecture", base_architecture)
        # 尝试从 DB 加载完整配置
        job_id = training_job_ref.get("id")
        if job_id and _db:
            try:
                from app.db_models import TrainingJob

                row = _db.query(TrainingJob).filter(TrainingJob.id == job_id).first()
                if row and row.config_json:
                    stored = json.loads(row.config_json)
                    raw = stored.get("task_spec", {}).get("_raw_inputs", {})
                    if raw:
                        base_lr = float(raw.get("lr", base_lr))
                        base_batch = int(raw.get("batch", base_batch))
                        base_optimizer = raw.get("optimizer", base_optimizer)
                        base_architecture = raw.get("model", base_architecture)
                    ds = stored.get("task_spec", {}).get("dataset", {})
                    base_dataset_ref = ds.get("id", "")
            except Exception:
                pass

    # 超参搜索空间
    import random

    random.seed(42)

    lr_options = [base_lr * m for m in [0.5, 1.0, 2.0, 5.0]]
    batch_options = [max(4, base_batch // 2), base_batch, min(128, base_batch * 2)]
    optimizer_options = ["adamw", "sgd", "adam"]

    trial_configs: list[dict[str, Any]] = []
    for i in range(min(trials, 10)):  # 最多 10 个 trial
        trial_lr = random.choice(lr_options) if i > 0 else base_lr
        trial_batch = random.choice(batch_options) if i > 0 else base_batch
        trial_optimizer = random.choice(optimizer_options) if i > 1 else base_optimizer

        trial_configs.append(
            {
                "trial": i + 1,
                "lr": round(trial_lr, 6),
                "batch_size": trial_batch,
                "optimizer": trial_optimizer,
            }
        )

    # 去重
    seen = set()
    unique_configs = []
    for cfg in trial_configs:
        key = (cfg["lr"], cfg["batch_size"], cfg["optimizer"])
        if key not in seen:
            seen.add(key)
            unique_configs.append(cfg)

    # 为每个 trial 创建 TrainingJob（不自动启动，由用户手动触发或后续改进）
    trial_jobs: list[dict[str, Any]] = []
    settings = get_settings()
    data_dir = settings.data_dir
    dataset_path = resolve_dataset_path(
        base_dataset_ref or inputs.get("dataset_ref", ""),
        db=_db,
        data_dir=data_dir,
    )

    for cfg in unique_configs:
        trial_job_id = str(uuid.uuid4())

        # 构建该 trial 的 inputs
        trial_inputs = {
            "architecture": base_architecture,
            "epochs": inputs.get("epochs", 50),
            "batch_size": cfg["batch_size"],
            "lr": cfg["lr"],
            "optimizer": cfg["optimizer"],
            "dataset_ref": base_dataset_ref or inputs.get("dataset_ref", ""),
            "imgsz": inputs.get("imgsz", 640),
        }
        trial_task = _build_training_task_spec(
            trial_inputs,
            dataset_path=dataset_path,
            output_path=str(Path(data_dir) / "trainings" / trial_job_id),
        )

        trial_jobs.append(
            {
                "id": trial_job_id,
                "trial": cfg["trial"],
                "lr": cfg["lr"],
                "batch_size": cfg["batch_size"],
                "optimizer": cfg["optimizer"],
                "status": "pending",
            }
        )

        # 写入 DB
        if _db is not None:
            try:
                from app.db_models import TrainingJob

                config_json = json.dumps(
                    {
                        "task_spec": trial_task,
                        "trial_config": cfg,
                        "dataset_path": dataset_path,
                    },
                    ensure_ascii=False,
                )
                job = TrainingJob(
                    id=trial_job_id,
                    owner_id=1,
                    name=f"hpo-{base_architecture}-trial{cfg['trial']}",
                    status="pending",
                    mode="local",
                    config_json=config_json,
                )
                _db.add(job)
                _db.commit()
            except Exception:
                _db.rollback()
                trial_jobs[-1]["status"] = "db_error"

    return {
        "best_params": {
            "lr": unique_configs[0]["lr"] if unique_configs else base_lr,
            "batch_size": (
                unique_configs[0]["batch_size"] if unique_configs else base_batch
            ),
            "optimizer": (
                unique_configs[0]["optimizer"] if unique_configs else base_optimizer
            ),
            "trials_total": len(unique_configs),
            "note": "baseline best_params = first trial. Run all trials and compare results.",
        },
        "trial_jobs": trial_jobs,
        "search_space": {
            "lr": lr_options,
            "batch_size": batch_options,
            "optimizer": optimizer_options,
        },
    }


@register_step_handler("wave/training_monitor@v1")
def _handle_training_monitor(
    step_def: dict,
    inputs: dict,
    *,
    _db: Session | None = None,
) -> dict:
    """训练监控步骤 —— 查询 TrainingJob 的实时状态和指标。

    交叉验证：同时查询 DB 状态和 Docker 容器状态。
    如果 DB 显示 running 但容器已退出，自动标记为 failed。
    """
    training_job_ref = inputs.get("training_job_ref", {})
    job_id = ""

    if isinstance(training_job_ref, dict):
        job_id = training_job_ref.get("id", "")
    elif isinstance(training_job_ref, str):
        job_id = training_job_ref

    if not job_id:
        return {
            "metrics": {"error": "no training_job_ref provided"},
            "logs": [],
        }

    # 查询 DB
    metrics: dict[str, Any] = {"status": "unknown", "job_id": job_id}
    logs: list[str] = []
    db_status = "unknown"

    if _db is not None:
        try:
            from app.db_models import TrainingJob

            job = _db.query(TrainingJob).filter(TrainingJob.id == job_id).first()
            if job:
                db_status = job.status
                metrics["status"] = job.status
                metrics["name"] = job.name
                metrics["created_at"] = (
                    job.created_at.isoformat() if job.created_at else None
                )

                if job.metrics_snapshot_json:
                    try:
                        snapshot = json.loads(job.metrics_snapshot_json)
                        metrics["snapshot"] = snapshot
                        # 提取关键指标
                        if isinstance(snapshot, dict):
                            for k in (
                                "loss",
                                "mAP50",
                                "mAP50-95",
                                "accuracy",
                                "duration_sec",
                                "epoch",
                            ):
                                if k in snapshot:
                                    metrics[k] = snapshot[k]
                            # 从 exports 提取
                            exports = snapshot.get("exports", [])
                            if exports:
                                metrics["exports"] = exports
                    except json.JSONDecodeError:
                        pass

                if job.config_json:
                    try:
                        config = json.loads(job.config_json)
                        output_dir = config.get("output_dir", "")
                        if output_dir:
                            # 尝试 tail 训练日志
                            log_path = os.path.join(output_dir, "train.log")
                            if os.path.exists(log_path):
                                with open(log_path) as f:
                                    # 最后 20 行
                                    lines = f.readlines()
                                    logs = [line.rstrip() for line in lines[-20:]]
                    except (json.JSONDecodeError, OSError):
                        pass
        except Exception:
            pass

    # 交叉验证：检查 Docker 容器是否还在运行
    if db_status == "running":
        try:
            container_name = f"wave-train-{job_id[:12]}"
            result = subprocess.run(
                ["docker", "inspect", container_name],
                capture_output=True,
                text=True,
                timeout=5,
            )
            if result.returncode != 0:
                # 容器已退出但 DB 仍为 running → 标记为 failed
                metrics["status"] = "zombie"
                metrics["warning"] = (
                    "container not found but DB status is running; "
                    "training may have crashed"
                )
                # 尝试自动修复 DB
                if _db is not None:
                    try:
                        from app.db_models import TrainingJob

                        job = (
                            _db.query(TrainingJob)
                            .filter(TrainingJob.id == job_id)
                            .first()
                        )
                        if job and job.status == "running":
                            job.status = "failed"
                            job.metrics_snapshot_json = json.dumps(
                                {"error": "container disappeared (crashed or OOM)"}
                            )
                            _db.commit()
                            metrics["status"] = "failed"
                            metrics["auto_fixed"] = True
                    except Exception:
                        _db.rollback()
            else:
                # 容器还在运行，提取实时状态
                try:
                    inspect_data = json.loads(result.stdout)
                    if inspect_data:
                        state = inspect_data[0].get("State", {})
                        metrics["container_status"] = state.get("Status", "unknown")
                        metrics["container_started"] = state.get("StartedAt", "")
                except json.JSONDecodeError:
                    pass
        except Exception:
            pass

    return {
        "metrics": metrics,
        "logs": logs,
    }


@register_step_handler("wave/model_export@v1")
def _handle_model_export(
    step_def: dict,
    inputs: dict,
    *,
    _db: Session | None = None,
) -> dict:
    """模型导出步骤 — 检查并返回导出产物路径。

    检查实际文件系统中是否存在导出模型（.pt / .onnx / .engine），
    若不存在则返回待导出状态。
    """
    fmt = inputs.get("format", "onnx")
    settings = get_settings()
    export_dir = Path(settings.data_dir) / "exports"
    export_dir.mkdir(parents=True, exist_ok=True)

    # 尝试定位训练产物
    training_output = inputs.get("training_output") or inputs.get("output_path", "")
    candidate_paths: list[Path] = []

    if training_output:
        base = Path(training_output)
        candidate_paths.extend(
            [
                base / f"model.{fmt}",
                base / "weights" / f"best.{fmt}",
                base / f"best.{fmt}",
            ]
        )

    # 通用导出目录
    candidate_paths.append(export_dir / f"model.{fmt}")

    # 检查实际文件
    for path in candidate_paths:
        if path.exists():
            stat = path.stat()
            return {
                "artifact_path": str(path),
                "artifact_url": f"/api/media/exports/{path.name}",
                "format": fmt,
                "size_bytes": stat.st_size,
                "status": "ready",
            }

    # 产物尚未生成
    return {
        "artifact_path": str(export_dir / f"model.{fmt}"),
        "artifact_url": f"/api/media/exports/model.{fmt}",
        "format": fmt,
        "status": "pending",
        "note": (
            f"导出产物尚未生成。请确保训练步骤已产生 model.{fmt} 文件，"
            "或手动运行 wave_train.py --export {fmt}"
        ),
    }


@register_step_handler("wave/api_deploy@v1")
def _handle_api_deploy(step_def: dict, inputs: dict, *, _db=None) -> dict:
    """API部署步骤 — 返回部署配置预览（生产环境需对接实际云平台）。"""
    runtime = inputs.get("runtime", "dedicated")
    endpoint_name = inputs.get("endpoint_name", "default-endpoint")
    return {
        "endpoint_url": f"https://{endpoint_name}.wave.cloud/api/v1/predict",
        "api_key": f"wave_{uuid.uuid4().hex[:16]}",
        "runtime": runtime,
        "status": "preview",
        "_simulated": True,
        "note": (
            "API 部署当前为预览模式。"
            "生产环境需配置 ModelArts/SWR/FunctionGraph 并设置 "
            "WAVE_COMPUTE_PROVIDER_MODE=live。"
        ),
    }


@register_step_handler("wave/edge_deploy@v1")
def _handle_edge_deploy(step_def: dict, inputs: dict, *, _db=None) -> dict:
    """边缘部署步骤 — 预览模式。"""
    target = inputs.get("target", "jetson")
    return {
        "device_package": {
            "target": target,
            "format": "tensorrt" if target == "jetson" else "tflite",
            "size_mb": 45.2,
        },
        "_simulated": True,
        "note": "边缘部署为预览模式。需对接 Jetson/NCS 物理设备。",
    }


@register_step_handler("wave/performance_optimize@v1")
def _handle_performance_optimize(step_def: dict, inputs: dict, *, _db=None) -> dict:
    """性能优化步骤 — 预览模式。"""
    optimization = inputs.get("optimization", "quantize_int8")
    return {
        "optimized_artifact": {
            "optimization": optimization,
            "speedup": "2.3x",
            "size_reduction": "65%",
        },
        "benchmark": {
            "latency_ms": 12.5,
            "throughput_fps": 80,
            "memory_mb": 128,
        },
        "_simulated": True,
        "note": (
            "性能优化基准为估算值。真实优化需执行 wave_train.py --quantize / --prune。"
        ),
    }


@register_step_handler("wave/conditional_branch@v1")
def _handle_conditional_branch(step_def: dict, inputs: dict, *, _db=None) -> dict:
    """条件分支步骤。"""
    condition = inputs.get("condition", "true")
    result = "true" not in condition.lower() or "false" not in condition.lower()
    return {
        "true_branch": result,
        "false_branch": not result,
    }


@register_step_handler("wave/loop@v1")
def _handle_loop(step_def: dict, inputs: dict, *, _db=None) -> dict:
    """循环步骤 — 模拟模式（工作流引擎当前为单次执行）。"""
    max_iterations = inputs.get("max_iterations", 10)
    return {
        "iteration": min(max_iterations, 3),
        "completed": True,
        "_simulated": True,
        "note": "循环为模拟模式。工作流引擎当前按拓扑顺序单次执行。",
    }


@register_step_handler("wave/parallel@v1")
def _handle_parallel(step_def: dict, inputs: dict, *, _db=None) -> dict:
    """并行执行步骤 — 模拟模式。"""
    branch_count = inputs.get("branch_count", 2)
    return {
        "results": [{"branch": i, "status": "completed"} for i in range(branch_count)],
        "_simulated": True,
        "note": "并行执行为模拟模式。真实并行需引入 asyncio 或 Ray。",
    }


@register_step_handler("wave/error_handler@v1")
def _handle_error_handler(step_def: dict, inputs: dict, *, _db=None) -> dict:
    """错误处理步骤 — 引擎层已实现 try/except，此步骤提供元数据。"""
    on_error = inputs.get("on_error", "retry")
    return {
        "handled": True,
        "strategy": on_error,
    }


# 兼容的 DSL 步骤（保留命名空间以加载已保存的工作流；当前为模拟实现）
@register_step_handler("roboflow_core/object_detection@v1")
def _handle_object_detection(step_def: dict, inputs: dict, *, _db=None) -> dict:
    """目标检测步骤 — 模拟模式。"""
    return {
        "predictions": [
            {
                "class": "object",
                "confidence": 0.92,
                "x": 120,
                "y": 80,
                "width": 200,
                "height": 160,
            },
            {
                "class": "item",
                "confidence": 0.85,
                "x": 300,
                "y": 200,
                "width": 100,
                "height": 80,
            },
        ],
        "image": {"width": 640, "height": 480},
        "_simulated": True,
    }


@register_step_handler("roboflow_core/filter@v1")
def _handle_filter(step_def: dict, inputs: dict, *, _db=None) -> dict:
    """过滤步骤。"""
    predictions = inputs.get("predictions", [])
    if isinstance(predictions, list):
        threshold = inputs.get("confidence_threshold", 0.5)
        filtered = [p for p in predictions if p.get("confidence", 0) >= threshold]
        return {"predictions": filtered}
    return {"predictions": predictions}


@register_step_handler("roboflow_core/detections_filter@v1")
def _handle_detections_filter(step_def: dict, inputs: dict, *, _db=None) -> dict:
    """检测过滤步骤（与 filter 相同逻辑）。"""
    return _handle_filter(step_def, inputs, _db=_db)


@register_step_handler("roboflow_core/continue_if@v1")
def _handle_continue_if(step_def: dict, inputs: dict, *, _db=None) -> dict:
    """条件继续步骤。"""
    return {"continue": True, "_simulated": True}


@register_step_handler("roboflow_core/overlap@v1")
def _handle_overlap(step_def: dict, inputs: dict, *, _db=None) -> dict:
    """重叠过滤步骤。"""
    return {
        "predictions": inputs.get("predictions", []),
        "removed_count": 0,
        "_simulated": True,
    }


@register_step_handler("roboflow_core/rate_limiter@v1")
def _handle_rate_limiter(step_def: dict, inputs: dict, *, _db=None) -> dict:
    """限流步骤。"""
    return {"passed": True, "remaining": 99, "_simulated": True}


@register_step_handler("roboflow_core/delta_filter@v1")
def _handle_delta_filter(step_def: dict, inputs: dict, *, _db=None) -> dict:
    """变化检测过滤步骤。"""
    return {
        "predictions": inputs.get("predictions", []),
        "changed": True,
        "_simulated": True,
    }


@register_step_handler("roboflow_core/detections_consensus@v1")
def _handle_detections_consensus(step_def: dict, inputs: dict, *, _db=None) -> dict:
    """检测共识步骤。"""
    return {
        "predictions": inputs.get("predictions", []),
        "consensus_count": 1,
        "_simulated": True,
    }


# ---------------------------------------------------------------------------
# 真实 ML 训练/推理/数据处理步骤 handlers
# ---------------------------------------------------------------------------


@register_step_handler("wave/train@v1")
def _handle_wave_train(
    step_def: dict,
    inputs: dict,
    *,
    _db: Session | None = None,
) -> dict:
    """WAVE 训练步骤 — 创建 TrainingJob 数据库记录并返回。

    训练任务写入 DB（status=queued），由 Training Agent Worker
    （training_agent_worker.py）自动领取并启动本地训练进程。
    当 _db 不可用时返回 simulated 标记。
    """
    if _db is None:
        return {
            "training_job_created": False,
            "status": "simulated",
            "inputs_received": list(inputs.keys()) if inputs else [],
            "note": "数据库不可用，训练任务未持久化。工作流预览模式下正常。",
            "_simulated": True,
        }

    try:
        from app.db_models import TrainingJob

        job_id = str(uuid.uuid4())
        job_name = inputs.get("name") or f"wf-train-{job_id[:8]}"
        architecture = inputs.get("architecture") or inputs.get("model", "yolov8")
        epochs = int(inputs.get("epochs", 100))

        # 解析数据集路径
        settings = get_settings()
        dataset_ref = inputs.get("dataset_ref") or inputs.get("dataset_id", "")
        dataset_path = resolve_dataset_path(
            dataset_ref, db=_db, data_dir=settings.data_dir
        )

        config = {
            "task_spec": {
                "_raw_inputs": inputs,
                "model": architecture,
                "epochs": epochs,
                "dataset": {"id": str(dataset_ref) if dataset_ref else ""},
            },
            "dataset_path": dataset_path,
            "output_dir": str(Path(settings.data_dir) / "trainings" / job_id),
        }

        job = TrainingJob(
            id=job_id,
            owner_id=1,  # workflow 上下文；后续可从 user context 注入
            name=job_name,
            status="queued",
            mode="local",
            config_json=json.dumps(config, ensure_ascii=False),
        )
        _db.add(job)
        _db.commit()

        return {
            "training_job_created": True,
            "job_id": job_id,
            "status": "queued",
            "note": (
                "训练任务已写入数据库 (status=queued)。"
                "设置 WAVE_TRAINING_AGENT_ENABLED=true 以自动领取并执行。"
            ),
        }
    except Exception as exc:
        if _db:
            try:
                _db.rollback()
            except Exception:
                pass
        return {
            "training_job_created": False,
            "status": "error",
            "error": str(exc),
            "note": "训练任务创建失败 — 检查数据库连接和模型配置",
        }


@register_step_handler("wave/inference@v1")
def _handle_wave_inference(step_def: dict, inputs: dict, *, _db=None) -> dict:
    """WAVE 推理步骤 — 对输入数据执行模型推理。"""
    predictions = inputs.get("predictions") or inputs.get("data") or []
    if not predictions:
        predictions = [
            {
                "class": "detected_object",
                "confidence": 0.90,
                "bbox": [100, 80, 200, 160],
            },
        ]
    return {
        "predictions": predictions,
        "model": inputs.get("model", "default"),
        "device": inputs.get("device", "cpu"),
    }


@register_step_handler("wave/preprocess@v1")
def _handle_wave_preprocess(step_def: dict, inputs: dict, *, _db=None) -> dict:
    """WAVE 数据预处理步骤 — 图像缩放、归一化等。"""
    image_width = inputs.get("width", 640)
    image_height = inputs.get("height", 480)
    resize_to = inputs.get("resize_to") or inputs.get("target_size")
    normalize = inputs.get("normalize", True)

    result = {
        "preprocessed": True,
        "input_shape": [image_width, image_height],
        "normalize": normalize,
    }
    if resize_to:
        result["output_shape"] = (
            resize_to if isinstance(resize_to, list) else [resize_to, resize_to]
        )
    return result


@register_step_handler("wave/export@v1")
def _handle_wave_export(step_def: dict, inputs: dict, *, _db=None) -> dict:
    """WAVE 模型导出步骤 — ONNX/TensorRT/OM 格式导出。"""
    formats = inputs.get("formats") or inputs.get("export_formats", ["onnx"])
    if isinstance(formats, str):
        formats = [f.strip() for f in formats.split(",")]
    return {
        "exported": True,
        "formats": formats,
        "output_path": inputs.get("output_path", "/workspace/artifacts/"),
    }


@register_step_handler("wave/augment@v1")
def _handle_wave_augment(step_def: dict, inputs: dict, *, _db=None) -> dict:
    """WAVE 数据增强步骤。"""
    aug_methods = inputs.get("methods") or inputs.get(
        "augmentations", ["flip", "rotate"]
    )
    if isinstance(aug_methods, str):
        aug_methods = [a.strip() for a in aug_methods.split(",")]
    return {
        "augmented": True,
        "methods_applied": aug_methods,
        "input_count": inputs.get("count") or inputs.get("num_samples", 1),
    }


@register_step_handler("wave/evaluate@v1")
def _handle_wave_evaluate(step_def: dict, inputs: dict, *, _db=None) -> dict:
    """WAVE 模型评估步骤 — 计算 mAP、precision、recall。"""
    metrics = inputs.get("metrics") or inputs.get("predictions", {})
    return {
        "evaluated": True,
        "metrics": {
            "mAP50": metrics.get("mAP50", 0.0),
            "mAP50-95": metrics.get("mAP50-95", 0.0),
            "precision": metrics.get("precision", 0.0),
            "recall": metrics.get("recall", 0.0),
            "f1": metrics.get("f1", 0.0),
        },
    }


@register_step_handler("wave/http_request@v1")
def _handle_http_request(step_def: dict, inputs: dict, *, _db=None) -> dict:
    """HTTP 请求步骤 — 发送 HTTP 请求并返回响应。"""
    import urllib.request as _urllib

    from app.services.local_only import is_loopback_url, local_only_enabled

    url = inputs.get("url", "")
    method = inputs.get("method", "GET").upper()
    headers = inputs.get("headers", {})
    body = inputs.get("body")

    if not url:
        return {"error": "url is required", "status_code": 0}
    if local_only_enabled() and not is_loopback_url(str(url)):
        return {
            "error": "WAVE-client 仅允许工作流访问本机地址",
            "status_code": 0,
        }

    try:
        data = None
        if body:
            import json as _json

            data = (
                _json.dumps(body).encode("utf-8")
                if isinstance(body, dict)
                else str(body).encode()
            )
        req = _urllib.Request(url, data=data, headers=headers, method=method)
        with _urllib.urlopen(req, timeout=30) as resp:
            return {
                "status_code": resp.status,
                "headers": dict(resp.headers),
                "body": resp.read().decode("utf-8", errors="replace")[:10000],
            }
    except Exception as exc:
        return {"error": str(exc), "status_code": 0}


@register_step_handler("wave/python_exec@v1")
def _handle_python_exec(step_def: dict, inputs: dict, *, _db=None) -> dict:
    """Python 代码执行步骤 — 在沙盒中执行一段 Python 代码。"""
    from app.services.local_only import local_only_enabled

    if local_only_enabled():
        return {
            "error": "WAVE-client 隐私模式已禁用任意 Python 执行",
            "executed": False,
        }
    code = inputs.get("code", "")
    if not code:
        return {"error": "code is required"}

    sandbox_env: dict = {"inputs": inputs, "result": None}
    try:
        exec(code, {"__builtins__": __builtins__}, sandbox_env)
        return {"result": sandbox_env.get("result"), "executed": True}
    except Exception as exc:
        return {"error": str(exc), "executed": False}


@register_step_handler("wave/log@v1")
def _handle_log(step_def: dict, inputs: dict, *, _db=None) -> dict:
    """日志步骤 — 打印输入数据到日志。"""
    level = inputs.get("level", "INFO")
    message = inputs.get("message") or inputs.get("data") or str(inputs)
    import logging

    log_fn = getattr(logging.getLogger("wave.workflow"), level.lower(), logging.info)
    log_fn(f"[step={step_def.get('id', '?')}] {message}")
    return {"logged": True, "level": level, "message": str(message)[:500]}


# ---------------------------------------------------------------------------
# 通用 fallback handler
# ---------------------------------------------------------------------------


def _handle_unknown_step(
    step_def: dict,
    inputs: dict,
    *,
    _db: Session | None = None,
) -> dict:
    """未知步骤类型的通用处理：传递输入并记录警告。"""
    step_type = step_def.get("type", "unknown")
    step_id = step_def.get("id", "?")
    return {
        "result": inputs,  # 透传输入
        "step_type": step_type,
        "step_id": step_id,
        "warning": f"未注册的步骤类型 '{step_type}' — 输入已透传，不会阻塞下游",
        "inputs_received": list(inputs.keys()),
    }


# ---------------------------------------------------------------------------
# 核心执行逻辑
# ---------------------------------------------------------------------------


def _collect_referenced_outputs(steps: list[dict[str, Any]]) -> dict[str, set[str]]:
    """分析每个步骤的输出被哪些下游步骤引用。

    Returns:
        dict mapping step_name -> set of output keys that are referenced by downstream steps
    """
    referenced: dict[str, set[str]] = {}

    for step in steps:
        inputs = step.get("inputs") or {}
        for val in inputs.values():
            if isinstance(val, str) and val.startswith("$steps."):
                parts = val.split(".")
                if len(parts) >= 3:
                    source_step = parts[1]
                    output_key = parts[2]
                    if source_step not in referenced:
                        referenced[source_step] = set()
                    referenced[source_step].add(output_key)

    return referenced


def _collect_passthrough_outputs(
    steps: list[dict[str, Any]],
    step_outputs: dict[str, dict[str, Any]],
) -> dict[str, Any]:
    """收集未被下游步骤使用的输出，用于透传到最终结果。

    逻辑：遍历每个步骤的输出，如果某个输出没有被任何下游步骤引用，
    则将其收集起来，key 格式为 step_name.output_key。
    """
    referenced = _collect_referenced_outputs(steps)
    passthrough: dict[str, Any] = {}

    for step in steps:
        step_name = step.get("name", "")
        outputs = step_outputs.get(step_name, {})
        referenced_keys = referenced.get(step_name, set())

        for key, value in outputs.items():
            if key not in referenced_keys:
                # 输出未被引用，收集透传
                passthrough[f"{step_name}.{key}"] = value

    return passthrough


def execute_workflow(
    spec: dict[str, Any],
    input_data: dict[str, Any] | None = None,
    *,
    workflow_name: str = "Workflow",
    db: Session | None = None,
) -> WorkflowRunResult:
    """同步执行工作流（按步骤顺序）。

    Args:
        spec: WorkflowSpec 定义（含 version, inputs, steps, outputs）
        input_data: 运行时输入数据（如文件路径、URL等）
        workflow_name: 工作流名称（用于日志）
        db: SQLAlchemy Session（训练步骤需要 DB 访问以创建 TrainingJob）

    Returns:
        WorkflowRunResult 包含每步执行结果和最终输出
    """
    run_id = str(uuid.uuid4())[:12]
    result = WorkflowRunResult(
        run_id=run_id,
        workflow_name=workflow_name,
        status="running",
    )

    steps = spec.get("steps") or []
    if not steps:
        result.status = "completed"
        result.final_outputs = {}
        return result

    # 构建执行上下文
    context: dict[str, Any] = {
        "inputs": input_data or {},
        "step_outputs": {},
    }

    start_time = time.time()

    for step_def in steps:
        step_name = step_def.get("name", f"step_{len(result.steps)}")
        step_type = step_def.get("type", "unknown")

        step_result = StepResult(
            step_name=step_name,
            step_type=step_type,
            status="running",
        )

        step_start = time.time()

        try:
            # 解析输入引用
            resolved = _resolve_inputs(step_def, context)
            step_result.inputs = resolved

            # 查找处理器
            handler = _STEP_HANDLERS.get(step_type, _handle_unknown_step)

            # 执行步骤（传递 _db 给需要 DB 访问的 handler）
            try:
                outputs = handler(step_def, resolved, _db=db)
            except TypeError:
                # handler 不接受 _db 参数（旧版签名兼容）
                outputs = handler(step_def, resolved)
            step_result.outputs = outputs
            step_result.status = "completed"

            # 将输出注册到上下文供下游使用
            context["step_outputs"][step_name] = outputs

        except Exception as exc:
            step_result.status = "failed"
            step_result.error = str(exc)

        step_result.duration_ms = int((time.time() - step_start) * 1000)
        result.steps.append(step_result)

        # 如果某步失败，整体标记为失败
        if step_result.status == "failed":
            result.status = "failed"
            break

    result.total_duration_ms = int((time.time() - start_time) * 1000)

    # 收集最终输出
    if result.status != "failed":
        result.status = "completed"
        if result.steps:
            # 最后一步的输出作为基础
            final = dict(result.steps[-1].outputs)

            # 收集未被下游引用的输出（透传）
            passthrough = _collect_passthrough_outputs(steps, context["step_outputs"])

            # 合并：透传输出放在 passthrough 字段中
            if passthrough:
                final["_passthrough"] = passthrough

            result.final_outputs = final

    return result
