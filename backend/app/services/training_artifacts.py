"""Persist training artifacts and connect exported ONNX files to ModelFile."""

from __future__ import annotations

import mimetypes
from pathlib import Path
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import SessionLocal
from app.db_models import ModelFile, TrainingJob, User
from app.services import jobs as jobs_service
from app.services.resource_files import record_resource_file


def collect_local_artifacts(output_dir: Path) -> list[dict[str, Any]]:
    base = Path(get_settings().data_dir).resolve()
    root = output_dir.resolve()
    try:
        root.relative_to(base)
    except ValueError as exc:
        raise ValueError("训练产物目录必须位于 DATA_DIR 内") from exc

    artifacts: list[dict[str, Any]] = []
    if not root.is_dir():
        return artifacts
    for path in sorted(root.rglob("*")):
        if not path.is_file() or any(part.startswith(".") for part in path.parts):
            continue
        relative_to_root = path.relative_to(root)
        if relative_to_root.parts and relative_to_root.parts[0] == "dataset":
            continue
        storage_key = path.resolve().relative_to(base).as_posix()
        artifacts.append(
            {
                "name": path.name,
                "kind": _artifact_kind(path),
                "storage_key": storage_key,
                "path": str(path),
                "size_bytes": path.stat().st_size,
            }
        )
    return artifacts


def register_local_model_artifact(
    db: Session,
    job: TrainingJob,
    path: Path,
) -> ModelFile:
    resolved = path.resolve()
    base = Path(get_settings().data_dir).resolve()
    try:
        storage_key = resolved.relative_to(base).as_posix()
    except ValueError as exc:
        raise ValueError("模型产物必须位于 DATA_DIR 内") from exc
    if not resolved.is_file() or resolved.suffix.casefold() != ".onnx":
        raise ValueError("可部署训练产物必须是存在的 ONNX 文件")

    existing = db.execute(
        select(ModelFile).where(
            ModelFile.owner_id == job.owner_id,
            ModelFile.storage_key == storage_key,
        )
    ).scalar_one_or_none()
    if existing:
        return existing

    owner = db.get(User, job.owner_id)
    if not owner:
        raise ValueError("训练任务所属用户不存在")
    model = ModelFile(
        owner_id=job.owner_id,
        wave_project_id=job.wave_project_id,
        filename=resolved.name,
        storage_key=storage_key,
        size_bytes=resolved.stat().st_size,
    )
    db.add(model)
    db.flush()
    record_resource_file(
        db,
        owner=owner,
        resource_type="model",
        resource_id=model.id,
        storage_key=storage_key,
        filename=model.filename,
        content_type="application/onnx",
        size_bytes=model.size_bytes,
    )
    return model


def sync_local_training_output(
    job_id: str,
    output_dir: Path,
    *,
    summary: dict[str, Any] | None = None,
    final_metrics: dict[str, Any] | None = None,
) -> dict[str, Any]:
    artifacts = collect_local_artifacts(output_dir)
    with SessionLocal() as db:
        job = db.get(TrainingJob, job_id)
        if not job:
            return {"artifacts": artifacts, "output_model_id": None}

        model: ModelFile | None = None
        onnx_paths = [
            Path(item["path"])
            for item in artifacts
            if str(item.get("name") or "").casefold().endswith(".onnx")
        ]
        if onnx_paths:
            model = register_local_model_artifact(db, job, onnx_paths[0])

        patch: dict[str, Any] = {
            "artifacts": artifacts,
            "deployment_ready": bool(model),
            "deployment_blocker": (
                None
                if model
                else "Training completed, but no ONNX export is available for deployment"
            ),
        }
        if summary:
            patch["training_summary"] = summary
            test_results = summary.get("test_results") or summary.get("metrics")
            if isinstance(test_results, dict):
                patch["test_results"] = test_results
        if final_metrics:
            patch["final_metrics"] = final_metrics
            patch.setdefault("test_results", final_metrics)
            for key in ("mAP50", "mAP50-95", "precision", "recall", "loss"):
                if key in final_metrics:
                    patch[key] = final_metrics[key]
        if model:
            patch.update(
                {
                    "output_model_id": model.id,
                    "output_model_filename": model.filename,
                    "output_model_runtime": "onnxruntime",
                }
            )
        jobs_service.update_metrics_snapshot(job, patch)
        from app.services.experiment_stats import persist_run

        # Refresh the OBS copy after artifact registration so the comparison
        # record includes deployable model and test-result metadata.
        persist_run(db, job)
        db.commit()
        return {
            "artifacts": artifacts,
            "output_model_id": model.id if model else None,
            "deployment_ready": bool(model),
            "deployment_blocker": patch["deployment_blocker"],
        }


def _artifact_kind(path: Path) -> str:
    suffix = path.suffix.casefold()
    if suffix == ".onnx":
        return "deployable_model"
    if suffix in {".pt", ".pth", ".torchscript"}:
        return "checkpoint"
    if suffix in {".csv", ".json", ".yaml", ".yml"}:
        return "report"
    return mimetypes.guess_type(path.name)[0] or "file"
