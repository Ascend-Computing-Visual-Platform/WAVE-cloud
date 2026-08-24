from __future__ import annotations

import uuid

from app.schemas.pipeline_spec import PipelineArtifact, PipelineSpec, PipelineStep
from app.schemas.task_spec import TaskSpec


def _artifact(name: str, kind: str, path: str | None = None) -> PipelineArtifact:
    return PipelineArtifact(name=name, kind=kind, path=path)


def _step(
    step_id: str,
    step_type: str,
    name: str,
    *,
    inputs: dict | None = None,
    outputs: dict | None = None,
    artifacts: list[PipelineArtifact] | None = None,
    logs: list[str] | None = None,
) -> PipelineStep:
    return PipelineStep(
        id=step_id,
        type=step_type,
        name=name,
        inputs=inputs or {},
        outputs=outputs or {},
        artifacts=artifacts or [],
        logs=logs or [],
    )


def build_pipeline_preview(task_spec: TaskSpec) -> PipelineSpec:
    steps: list[PipelineStep] = [
        _step(
            "dataset_check",
            "dataset_check",
            "校验数据集结构",
            inputs={
                "dataset_id": task_spec.dataset.id,
                "version_id": task_spec.dataset.version_id,
                "format": task_spec.dataset.format,
                "local_path": task_spec.dataset.local_path,
            },
            outputs={"contract": "dataset manifest + split summary"},
        ),
        _step(
            "dataset_convert",
            "dataset_convert",
            "转换为训练框架输入",
            inputs={"target_format": _target_training_format(task_spec)},
            outputs={"manifest": "artifacts/dataset_manifest.json"},
            artifacts=[
                _artifact(
                    "dataset_manifest.json",
                    "dataset_manifest",
                    "artifacts/dataset_manifest.json",
                )
            ],
        ),
        _step(
            "train",
            "train",
            "训练模型",
            inputs={
                "task_type": task_spec.task_type,
                "model": task_spec.model.name,
                "epochs": task_spec.train.epochs,
                "batch": task_spec.train.batch,
                "imgsz": task_spec.train.imgsz,
                "optimizer": task_spec.train.optimizer,
                "lr": task_spec.train.lr,
            },
            artifacts=[
                _artifact("checkpoint.pt", "checkpoint", "artifacts/checkpoint.pt"),
                _artifact(
                    "train_metrics.json", "metrics", "artifacts/train_metrics.json"
                ),
            ],
        ),
        _step(
            "evaluate",
            "evaluate",
            "评估模型",
            inputs={"checkpoint": "$steps.train.checkpoint"},
            artifacts=[
                _artifact("eval_metrics.json", "metrics", "artifacts/eval_metrics.json")
            ],
        ),
    ]

    if task_spec.compression.distill.enabled:
        steps.append(
            _step(
                "distill",
                "distill",
                "知识蒸馏",
                inputs={
                    "teacher_model": task_spec.compression.distill.teacher_model,
                    "alpha": task_spec.compression.distill.alpha,
                    "temperature": task_spec.compression.distill.temperature,
                },
                artifacts=[
                    _artifact(
                        "student_checkpoint.pt",
                        "checkpoint",
                        "artifacts/student_checkpoint.pt",
                    )
                ],
            )
        )

    if task_spec.compression.prune.enabled:
        steps.append(
            _step(
                "prune",
                "prune",
                "模型剪枝",
                inputs={
                    "method": task_spec.compression.prune.method,
                    "ratio": task_spec.compression.prune.ratio,
                    "finetune_epochs": task_spec.compression.prune.finetune_epochs,
                },
                artifacts=[
                    _artifact(
                        "pruned_model.pt", "checkpoint", "artifacts/pruned_model.pt"
                    )
                ],
            )
        )

    if task_spec.compression.quantize.enabled:
        steps.append(
            _step(
                "quantize",
                "quantize",
                "模型量化",
                inputs={
                    "method": task_spec.compression.quantize.method,
                    "backend": task_spec.compression.quantize.backend,
                },
                artifacts=[
                    _artifact(
                        "quantized_model.onnx",
                        "optimized_model",
                        "artifacts/quantized_model.onnx",
                    )
                ],
            )
        )

    steps.append(
        _step(
            "export",
            "export",
            "导出模型",
            inputs={"formats": task_spec.export.formats},
            artifacts=[
                _artifact(
                    f"model.{_format_suffix(fmt)}",
                    "export",
                    f"artifacts/model.{_format_suffix(fmt)}",
                )
                for fmt in task_spec.export.formats
            ],
        )
    )

    if task_spec.export.benchmark:
        steps.append(
            _step(
                "benchmark",
                "benchmark",
                "性能基准测试",
                inputs={"formats": task_spec.export.formats},
                artifacts=[
                    _artifact(
                        "benchmark.json",
                        "benchmark",
                        "artifacts/benchmark.json",
                    )
                ],
            )
        )

    if "ascend_om" in task_spec.export.formats:
        steps.append(
            _step(
                "deploy_validate",
                "deploy_validate",
                "Ascend 310 部署验证",
                inputs={"target": "ascend_310", "artifact": "model.om"},
                artifacts=[
                    _artifact(
                        "ascend_validate.json",
                        "deploy_validation",
                        "artifacts/ascend_validate.json",
                    )
                ],
            )
        )

    return PipelineSpec(
        id=f"preview-{uuid.uuid4().hex[:12]}",
        status="preview",
        task_type=task_spec.task_type,
        provider=task_spec.compute.provider,
        steps=steps,
        estimated={
            "max_budget": task_spec.compute.max_budget,
            "max_hours": task_spec.compute.max_hours,
            "gpu_type": task_spec.compute.gpu_type,
            "dry_run_only": True,
        },
    )


def _target_training_format(task_spec: TaskSpec) -> str:
    if task_spec.task_type == "classify":
        return "imagefolder"
    if task_spec.task_type == "track":
        return "mot"
    if task_spec.task_type == "segment":
        if task_spec.dataset.format == "mask-pairs":
            return "mask-pairs"
        return "coco-seg"
    return "yolo"


def _format_suffix(fmt: str) -> str:
    return {
        "torchscript": "torchscript.pt",
        "onnx": "onnx",
        "tensorrt": "engine",
        "ascend_om": "om",
    }.get(fmt, fmt)
