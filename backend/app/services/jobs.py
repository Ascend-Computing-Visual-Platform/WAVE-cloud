from __future__ import annotations

import json
import re

from app.db_models import TrainingJob
from app.services import obs as obs_service

_META_RE = re.compile(r"^meta-(\d+)$", re.IGNORECASE)
_V_RE = re.compile(r"^v(\d+)$", re.IGNORECASE)

JOB_STATUSES = frozenset({"queued", "running", "succeeded", "failed", "paused"})
JOB_MODES = frozenset({"local", "cloud"})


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
    storage_key = f"wave/jobs/{job_id}/checkpoints/latest.pth"
    return obs_service.storage_uri(storage_key)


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
        "git_commit": job.git_commit,
        "obs_checkpoint_key": job.obs_checkpoint_key,
        "db_meta_version": job.db_meta_version,
        "hyperparams": hyperparams,
        "metrics_summary": metrics_summary,
        "updated_at": updated.isoformat() if updated else None,
    }
