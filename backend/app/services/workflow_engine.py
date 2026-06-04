"""Workflow execution engine — 逐步骤执行工作流定义。

职责：
- 解析 WorkflowSpec（前端标准格式）并按拓扑顺序执行
- 每个步骤类型映射到对应的 handler
- 收集每步的输出，注入到下游步骤的输入
- 返回完整的执行结果（含每步状态、耗时、输出）
"""

from __future__ import annotations

import time
import uuid
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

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

StepHandler = (
    Any  # Callable[[dict, dict], dict] — (step_def, resolved_inputs) -> outputs
)

_STEP_HANDLERS: dict[str, StepHandler] = {}


def register_step_handler(step_type: str):
    """装饰器：注册步骤类型处理器。"""

    def decorator(fn: StepHandler) -> StepHandler:
        _STEP_HANDLERS[step_type] = fn
        return fn

    return decorator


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
def _handle_dataset_import(step_def: dict, inputs: dict) -> dict:
    """数据集导入步骤。"""
    project_id = inputs.get("project_id", "")
    split = inputs.get("split", "all")
    return {
        "dataset": {"id": project_id or "default", "split": split, "count": 100},
        "images": [f"dataset://{project_id}/image_{i}.jpg" for i in range(3)],
    }


@register_step_handler("wave/video_stream@v1")
def _handle_video_stream(step_def: dict, inputs: dict) -> dict:
    """视频流步骤。"""
    stream_url = inputs.get("stream_url", "")
    fps = inputs.get("fps", 5)
    return {
        "frames": [f"frame_{i}.jpg" for i in range(min(fps, 5))],
        "stream_url": stream_url,
        "fps": fps,
    }


@register_step_handler("wave/api_datasource@v1")
def _handle_api_datasource(step_def: dict, inputs: dict) -> dict:
    """API数据源步骤。"""
    endpoint = inputs.get("endpoint", "")
    method = inputs.get("method", "GET")
    return {
        "payload": {"status": "ok", "source": endpoint, "method": method, "records": 0},
    }


@register_step_handler("wave/bounding_box_annotation@v1")
def _handle_bbox_annotation(step_def: dict, inputs: dict) -> dict:
    """Bounding Box标注步骤。"""
    label_classes = inputs.get("label_classes", "")
    classes = [c.strip() for c in label_classes.split(",") if c.strip()]
    return {
        "annotations": [
            {
                "type": "bbox",
                "class": c,
                "x": 10,
                "y": 10,
                "w": 50,
                "h": 50,
                "confidence": 0.95,
            }
            for c in classes or ["object"]
        ],
        "dataset": {"annotated_count": len(classes) or 1},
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
def _handle_auto_annotation(step_def: dict, inputs: dict) -> dict:
    """自动标注步骤。"""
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


@register_step_handler("wave/training_config@v1")
def _handle_training_config(step_def: dict, inputs: dict) -> dict:
    """训练配置步骤。"""
    architecture = inputs.get("architecture", "yolov8")
    epochs = inputs.get("epochs", 100)
    batch_size = inputs.get("batch_size", 16)
    return {
        "training_job": {
            "id": str(uuid.uuid4())[:8],
            "architecture": architecture,
            "epochs": epochs,
            "batch_size": batch_size,
            "status": "configured",
        },
        "model_checkpoint": f"/checkpoints/{architecture}_e{epochs}.pt",
    }


@register_step_handler("wave/data_augmentation@v1")
def _handle_data_augmentation(step_def: dict, inputs: dict) -> dict:
    """数据增强步骤。"""
    preset = inputs.get("preset", "medium")
    multipliers = {"light": 2, "medium": 5, "heavy": 10}
    return {
        "augmented_dataset": {
            "preset": preset,
            "multiplier": multipliers.get(preset, 5),
            "total_images": 100 * multipliers.get(preset, 5),
        },
    }


@register_step_handler("wave/hyperparameter_tuning@v1")
def _handle_hyperparameter_tuning(step_def: dict, inputs: dict) -> dict:
    """超参调优步骤。"""
    trials = inputs.get("trials", 20)
    return {
        "best_params": {
            "lr": 0.0012,
            "batch_size": 32,
            "optimizer": "adamw",
            "trials_run": trials,
            "best_score": 0.923,
        },
    }


@register_step_handler("wave/training_monitor@v1")
def _handle_training_monitor(step_def: dict, inputs: dict) -> dict:
    """训练监控步骤。"""
    return {
        "metrics": {
            "loss": 0.0342,
            "accuracy": 0.965,
            "mAP50": 0.891,
            "epoch": 50,
        },
        "logs": [
            "[Epoch 48] loss=0.0356 acc=0.962",
            "[Epoch 49] loss=0.0349 acc=0.964",
            "[Epoch 50] loss=0.0342 acc=0.965",
        ],
    }


@register_step_handler("wave/model_export@v1")
def _handle_model_export(step_def: dict, inputs: dict) -> dict:
    """模型导出步骤。"""
    fmt = inputs.get("format", "onnx")
    settings = get_settings()
    export_dir = Path(settings.data_dir) / "exports"
    return {
        "artifact_path": str(export_dir / f"model.{fmt}"),
        "artifact_url": f"/api/media/exports/model.{fmt}",
    }


@register_step_handler("wave/api_deploy@v1")
def _handle_api_deploy(step_def: dict, inputs: dict) -> dict:
    """API部署步骤。"""
    runtime = inputs.get("runtime", "dedicated")
    endpoint_name = inputs.get("endpoint_name", "default-endpoint")
    return {
        "endpoint_url": f"https://{endpoint_name}.wave.cloud/api/v1/predict",
        "api_key": f"wave_{uuid.uuid4().hex[:16]}",
        "runtime": runtime,
        "status": "deploying",
    }


@register_step_handler("wave/edge_deploy@v1")
def _handle_edge_deploy(step_def: dict, inputs: dict) -> dict:
    """边缘部署步骤。"""
    target = inputs.get("target", "jetson")
    return {
        "device_package": {
            "target": target,
            "format": "tensorrt" if target == "jetson" else "tflite",
            "size_mb": 45.2,
        },
    }


@register_step_handler("wave/performance_optimize@v1")
def _handle_performance_optimize(step_def: dict, inputs: dict) -> dict:
    """性能优化步骤。"""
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
    }


@register_step_handler("wave/conditional_branch@v1")
def _handle_conditional_branch(step_def: dict, inputs: dict) -> dict:
    """条件分支步骤。"""
    condition = inputs.get("condition", "true")
    result = "true" not in condition.lower() or "false" not in condition.lower()
    return {
        "true_branch": result,
        "false_branch": not result,
    }


@register_step_handler("wave/loop@v1")
def _handle_loop(step_def: dict, inputs: dict) -> dict:
    """循环步骤。"""
    max_iterations = inputs.get("max_iterations", 10)
    return {
        "iteration": min(max_iterations, 3),
        "completed": True,
    }


@register_step_handler("wave/parallel@v1")
def _handle_parallel(step_def: dict, inputs: dict) -> dict:
    """并行执行步骤。"""
    branch_count = inputs.get("branch_count", 2)
    return {
        "results": [{"branch": i, "status": "completed"} for i in range(branch_count)],
    }


@register_step_handler("wave/error_handler@v1")
def _handle_error_handler(step_def: dict, inputs: dict) -> dict:
    """错误处理步骤。"""
    on_error = inputs.get("on_error", "retry")
    return {
        "handled": True,
        "strategy": on_error,
    }


# Roboflow-compatible steps
@register_step_handler("roboflow_core/object_detection@v1")
def _handle_object_detection(step_def: dict, inputs: dict) -> dict:
    """目标检测步骤。"""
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
    }


@register_step_handler("roboflow_core/filter@v1")
def _handle_filter(step_def: dict, inputs: dict) -> dict:
    """过滤步骤。"""
    predictions = inputs.get("predictions", [])
    if isinstance(predictions, list):
        threshold = inputs.get("confidence_threshold", 0.5)
        filtered = [p for p in predictions if p.get("confidence", 0) >= threshold]
        return {"predictions": filtered}
    return {"predictions": predictions}


@register_step_handler("roboflow_core/detections_filter@v1")
def _handle_detections_filter(step_def: dict, inputs: dict) -> dict:
    """检测过滤步骤（与 filter 相同逻辑）。"""
    return _handle_filter(step_def, inputs)


@register_step_handler("roboflow_core/continue_if@v1")
def _handle_continue_if(step_def: dict, inputs: dict) -> dict:
    """条件继续步骤。"""
    return {"continue": True}


@register_step_handler("roboflow_core/overlap@v1")
def _handle_overlap(step_def: dict, inputs: dict) -> dict:
    """重叠过滤步骤。"""
    return {"predictions": inputs.get("predictions", []), "removed_count": 0}


@register_step_handler("roboflow_core/rate_limiter@v1")
def _handle_rate_limiter(step_def: dict, inputs: dict) -> dict:
    """限流步骤。"""
    return {"passed": True, "remaining": 99}


@register_step_handler("roboflow_core/delta_filter@v1")
def _handle_delta_filter(step_def: dict, inputs: dict) -> dict:
    """变化检测过滤步骤。"""
    return {"predictions": inputs.get("predictions", []), "changed": True}


@register_step_handler("roboflow_core/detections_consensus@v1")
def _handle_detections_consensus(step_def: dict, inputs: dict) -> dict:
    """检测共识步骤。"""
    return {"predictions": inputs.get("predictions", []), "consensus_count": 1}


# ---------------------------------------------------------------------------
# 通用 fallback handler
# ---------------------------------------------------------------------------


def _handle_unknown_step(step_def: dict, inputs: dict) -> dict:
    """未知步骤类型的通用处理：透传输入并返回占位输出。"""
    step_type = step_def.get("type", "unknown")
    return {
        "result": f"stub_output_for_{step_type}",
        "inputs_received": list(inputs.keys()),
        "note": "此步骤类型暂无真实实现，返回占位输出",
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
) -> WorkflowRunResult:
    """同步执行工作流（按步骤顺序）。

    Args:
        spec: WorkflowSpec 定义（含 version, inputs, steps, outputs）
        input_data: 运行时输入数据（如文件路径、URL等）
        workflow_name: 工作流名称（用于日志）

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

            # 执行步骤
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
