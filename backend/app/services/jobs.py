from __future__ import annotations

from datetime import datetime, timezone
import json
import re
from typing import Any
from pathlib import Path

from app.db_models import TrainingJob
from app.services import obs as obs_service
from app.storage_local import list_local_files

_META_RE = re.compile(r"^meta-(\d+)$", re.IGNORECASE)
_V_RE = re.compile(r"^v(\d+)$", re.IGNORECASE)

JOB_STATUSES = frozenset({"queued", "running", "succeeded", "failed", "paused"})
JOB_MODES = frozenset({"local", "cloud"})
FINAL_JOB_STATUSES = frozenset({"succeeded", "failed", "stopped"})


def next_meta_version(current: str | None) -> str:
    if not current:
        return "meta-1"
    m = _META_RE.match(current.strip())
    if m:
        return f"meta-{int(m.group(1)) + 1}"
    v = _V_RE.match(current.strip())
    if v:
        return f"meta-{int(v.group(1)) + 1}"
    return "meta-1"


def checkpoint_uri_for_job(job_id: str) -> str:
    storage_key = f"{checkpoint_prefix_for_job(job_id)}/latest.pth"
    return obs_service.storage_uri(storage_key)


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def load_json_object(raw: str | None) -> dict[str, Any]:
    if not raw:
        return {}
    try:
        value = json.loads(raw)
    except json.JSONDecodeError:
        return {}
    return value if isinstance(value, dict) else {}


def update_metrics_snapshot(job: TrainingJob, patch: dict[str, Any]) -> dict[str, Any]:
    snapshot = load_json_object(job.metrics_snapshot_json)
    snapshot.update(patch)
    snapshot["updated_at"] = _utc_now_iso()
    job.metrics_snapshot_json = json.dumps(snapshot, ensure_ascii=False)
    return snapshot


def checkpoint_prefix_for_job(job_id: str) -> str:
    return f"wave/jobs/{job_id}/checkpoints"


def _format_local_mtime(value: float | None) -> str | None:
    if value is None:
        return None
    return datetime.fromtimestamp(value, tz=timezone.utc).isoformat()


def list_checkpoints_for_job(job: TrainingJob) -> dict:
    prefix = checkpoint_prefix_for_job(job.id)
    rows = obs_service.list_objects(prefix)
    storage = "obs" if rows is not None else "local"
    if rows is None:
        rows = list_local_files(prefix)

    current_key = ""
    if job.obs_checkpoint_key:
        current_key = job.obs_checkpoint_key.split("://", 1)[-1]
        if "/" in current_key and current_key.startswith("wave/") is False:
            current_key = current_key.split("/", 1)[-1]

    checkpoints = []
    for row in rows:
        key = str(row.get("key") or "")
        if not key:
            continue
        modified = row.get("last_modified")
        if isinstance(modified, float):
            modified = _format_local_mtime(modified)
        checkpoints.append(
            {
                "filename": Path(key).name,
                "storage_key": key,
                "uri": obs_service.storage_uri(key),
                "size": int(row.get("size") or 0),
                "last_modified": modified,
                "is_latest": key == current_key or key.endswith("/latest.pth"),
            }
        )

    return {
        "job_id": job.id,
        "prefix": prefix,
        "storage": storage,
        "checkpoints": checkpoints,
    }


def job_to_dict(job: TrainingJob) -> dict:
    updated = job.updated_at or job.created_at
    hyperparams = None
    metrics_summary = None
    if job.config_json:
        try:
            hyperparams = json.loads(job.config_json)
        except json.JSONDecodeError:
            hyperparams = None
    if job.metrics_snapshot_json:
        try:
            metrics_summary = json.loads(job.metrics_snapshot_json)
        except json.JSONDecodeError:
            metrics_summary = None
    return {
        "id": job.id,
        "name": job.name,
        "status": job.status,
        "mode": job.mode,
        "remote_job_id": job.remote_job_id,
        "accelerator": job.accelerator,
        "git_commit": job.git_commit,
        "obs_checkpoint_key": job.obs_checkpoint_key,
        "db_meta_version": job.db_meta_version,
        "wave_project_id": job.wave_project_id,
        "wave_version_id": job.wave_version_id,
        "experiment_id": job.experiment_id,
        "release_id": job.release_id,
        "stats_storage_key": job.stats_storage_key,
        "started_at": job.started_at.isoformat() if job.started_at else None,
        "finished_at": job.finished_at.isoformat() if job.finished_at else None,
        "queue_duration_ms": job.queue_duration_ms,
        "training_duration_ms": job.training_duration_ms,
        "total_duration_ms": job.total_duration_ms,
        "stats_upload_error": job.stats_upload_error,
        "hyperparams": hyperparams,
        "metrics_summary": metrics_summary,
        "created_at": job.created_at.isoformat() if job.created_at else None,
        "updated_at": updated.isoformat() if updated else None,
    }
