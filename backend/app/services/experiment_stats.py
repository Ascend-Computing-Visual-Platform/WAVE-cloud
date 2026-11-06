"""Persist and aggregate training experiment runs.

The database is the query index, while each completed run is also copied to the
user's OBS project prefix so it survives application/container replacement.
"""

from __future__ import annotations

from datetime import datetime, timezone
import json
from statistics import mean
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db_models import Project, TrainingJob, User
from app.services import jobs as jobs_service
from app.services.user_storage import UserStorage
from app.storage_local import storage_path_segment


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def mark_started(job: TrainingJob, now: datetime | None = None) -> None:
    now = now or utc_now()
    if job.started_at is None:
        job.started_at = now
    if job.created_at:
        job.queue_duration_ms = max(
            0, int((now - _aware(job.created_at)).total_seconds() * 1000)
        )


def mark_finished(job: TrainingJob, now: datetime | None = None) -> None:
    now = now or utc_now()
    if job.started_at is None:
        mark_started(job, now)
    job.finished_at = now
    if job.started_at:
        job.training_duration_ms = max(
            0, int((now - _aware(job.started_at)).total_seconds() * 1000)
        )
    if job.created_at:
        job.total_duration_ms = max(
            0, int((now - _aware(job.created_at)).total_seconds() * 1000)
        )


def persist_run(db: Session, job: TrainingJob) -> dict[str, Any]:
    """Write a completed run to the owner's project-scoped OBS prefix.

    The caller may commit the job after this function. Upload errors are kept on
    the job and never change its already-recorded training status.
    """
    project_name = None
    if job.wave_project_id:
        project_name = db.scalar(
            select(Project.name).where(Project.id == job.wave_project_id)
        )
    config = jobs_service.load_json_object(job.config_json)
    task_spec = config.get("task_spec") if isinstance(config, dict) else None
    dataset_id = (
        task_spec.get("dataset", {}).get("id") if isinstance(task_spec, dict) else None
    )
    project_segment = storage_path_segment(project_name or str(dataset_id or "project"))
    experiment_id = (job.experiment_id or f"job-{job.id}").strip()
    # Keep the same datasets/<project> prefix used by uploaded project images.
    relative_key = job.stats_storage_key or (
        f"datasets/{project_segment}/experiments/{storage_path_segment(experiment_id)}/{job.id}.json"
    )
    payload = run_payload(db, job)
    try:
        owner = db.get(User, job.owner_id)
        if owner is None:
            raise RuntimeError("training job owner no longer exists")
        storage = UserStorage(db, owner)
        payload["stats_storage_key"] = storage.scoped_key(relative_key)
        stored = storage.put_bytes(
            relative_key,
            json.dumps(payload, ensure_ascii=False, indent=2).encode("utf-8"),
            "application/json",
        )
        job.stats_storage_key = stored.key
        job.stats_upload_error = None
    except Exception as exc:  # OBS can be temporarily unavailable; keep DB result.
        job.stats_upload_error = str(exc)[:2000]
    return payload


def run_payload(db: Session, job: TrainingJob) -> dict[str, Any]:
    project_name = (
        db.scalar(select(Project.name).where(Project.id == job.wave_project_id))
        if job.wave_project_id
        else None
    )
    return {
        "job_id": job.id,
        "project_id": job.wave_project_id,
        "project_name": project_name,
        "experiment_id": job.experiment_id,
        "release_id": job.release_id,
        "status": job.status,
        "mode": job.mode,
        "provider": _provider(job),
        "accelerator": job.accelerator,
        "git_commit": job.git_commit,
        "queued_at": _iso(job.created_at),
        "started_at": _iso(job.started_at),
        "finished_at": _iso(job.finished_at),
        "queue_duration_ms": job.queue_duration_ms,
        "training_duration_ms": job.training_duration_ms,
        "total_duration_ms": job.total_duration_ms,
        "metrics": jobs_service.load_json_object(job.metrics_snapshot_json),
        "stats_storage_key": job.stats_storage_key,
    }


def compare_runs(rows: list[TrainingJob]) -> dict[str, Any]:
    groups: dict[str, list[TrainingJob]] = {}
    for job in rows:
        groups.setdefault(job.release_id or "unlabeled", []).append(job)
    return {
        "experiment_id": rows[0].experiment_id if rows else None,
        "runs": [
            run_summary(release_id, jobs) for release_id, jobs in sorted(groups.items())
        ],
        "jobs": [
            {
                "job_id": job.id,
                "release_id": job.release_id,
                "status": job.status,
                "stats_storage_key": job.stats_storage_key,
                "metrics": jobs_service.load_json_object(job.metrics_snapshot_json),
            }
            for job in rows
        ],
    }


def run_summary(release_id: str, rows: list[TrainingJob]) -> dict[str, Any]:
    queue = [x.queue_duration_ms for x in rows if x.queue_duration_ms is not None]
    training = [
        x.training_duration_ms for x in rows if x.training_duration_ms is not None
    ]
    total = [x.total_duration_ms for x in rows if x.total_duration_ms is not None]
    succeeded = sum(1 for x in rows if x.status == "succeeded")
    metric_values: dict[str, list[float]] = {}
    for row in rows:
        for key, value in _final_numeric_metrics(row).items():
            metric_values.setdefault(key, []).append(value)
    return {
        "release_id": release_id,
        "count": len(rows),
        "succeeded": succeeded,
        "failed": sum(1 for x in rows if x.status == "failed"),
        "success_rate": round(succeeded / len(rows), 4) if rows else 0,
        "queue_duration_ms": _stats(queue),
        "training_duration_ms": _stats(training),
        "total_duration_ms": _stats(total),
        "metrics_average": {
            key: round(mean(values), 6) for key, values in sorted(metric_values.items())
        },
    }


def _stats(values: list[int]) -> dict[str, int | None]:
    if not values:
        return {"average": None, "p50": None, "p95": None}
    return {
        "average": round(mean(values)),
        "p50": _percentile(values, 0.50),
        "p95": _percentile(values, 0.95),
    }


def _percentile(values: list[int], fraction: float) -> int:
    ordered = sorted(values)
    index = min(len(ordered) - 1, round((len(ordered) - 1) * fraction))
    return int(ordered[index])


def _provider(job: TrainingJob) -> str | None:
    config = jobs_service.load_json_object(job.config_json)
    task_spec = config.get("task_spec")
    compute = task_spec.get("compute") if isinstance(task_spec, dict) else None
    value = compute.get("provider") if isinstance(compute, dict) else None
    return value if isinstance(value, str) else None


def _final_numeric_metrics(job: TrainingJob) -> dict[str, float]:
    snapshot = jobs_service.load_json_object(job.metrics_snapshot_json)
    candidates: list[dict[str, Any]] = [snapshot]
    for key in ("final_metrics", "test_results"):
        nested = snapshot.get(key)
        if isinstance(nested, dict):
            candidates.append(nested)
    result: dict[str, float] = {}
    for candidate in candidates:
        for key, value in candidate.items():
            if isinstance(value, bool) or not isinstance(value, (int, float)):
                continue
            result[str(key)] = float(value)
    return result


def _aware(value: datetime) -> datetime:
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


def _iso(value: datetime | None) -> str | None:
    return _aware(value).isoformat() if value else None
