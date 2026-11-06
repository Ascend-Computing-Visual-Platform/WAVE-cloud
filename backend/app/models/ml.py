from __future__ import annotations

from datetime import datetime
import json
import os
import uuid
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from app.models.user import User

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text, event, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.models._base import _uuid


class ModelFile(Base):
    __tablename__ = "model_files"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=_uuid)
    owner_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    wave_project_id: Mapped[int | None] = mapped_column(
        ForeignKey("projects.id"), nullable=True, index=True
    )
    filename: Mapped[str] = mapped_column(String(512))
    storage_key: Mapped[str] = mapped_column(String(1024))
    size_bytes: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class CodeArtsBinding(Base):
    __tablename__ = "codearts_bindings"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=_uuid)
    owner_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    name: Mapped[str] = mapped_column(String(256))
    repo_url: Mapped[str] = mapped_column(String(1024))
    default_branch: Mapped[str] = mapped_column(String(128), default="main")
    project_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class TrainingJob(Base):
    __tablename__ = "training_jobs"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=_uuid)
    owner_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    name: Mapped[str] = mapped_column(String(256))
    status: Mapped[str] = mapped_column(
        String(32), default="queued"
    )  # queued|running|succeeded|failed|paused
    mode: Mapped[str] = mapped_column(String(16), default="local")  # local|cloud
    remote_job_id: Mapped[str | None] = mapped_column(  # 云 Provider 返回的作业 ID
        String(256), nullable=True, index=True
    )
    accelerator: Mapped[str | None] = mapped_column(  # 实际使用的算力规格 (spec_id)
        String(128), nullable=True
    )
    git_commit: Mapped[str | None] = mapped_column(String(64), nullable=True)
    obs_checkpoint_key: Mapped[str | None] = mapped_column(String(1024), nullable=True)
    db_meta_version: Mapped[str | None] = mapped_column(String(64), nullable=True)
    wave_project_id: Mapped[int | None] = mapped_column(
        ForeignKey("projects.id"), nullable=True, index=True
    )
    wave_version_id: Mapped[str | None] = mapped_column(
        String(64), nullable=True, index=True
    )
    team_id: Mapped[int | None] = mapped_column(
        ForeignKey("teams.id"), nullable=True, index=True
    )
    experiment_id: Mapped[str | None] = mapped_column(
        String(128), nullable=True, index=True
    )
    release_id: Mapped[str | None] = mapped_column(
        String(128), nullable=True, index=True
    )
    stats_storage_key: Mapped[str | None] = mapped_column(String(1024), nullable=True)
    started_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    finished_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    queue_duration_ms: Mapped[int | None] = mapped_column(Integer, nullable=True)
    training_duration_ms: Mapped[int | None] = mapped_column(Integer, nullable=True)
    total_duration_ms: Mapped[int | None] = mapped_column(Integer, nullable=True)
    stats_upload_error: Mapped[str | None] = mapped_column(Text, nullable=True)
    config_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    metrics_snapshot_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    owner: Mapped["User"] = relationship(back_populates="training_jobs")


@event.listens_for(TrainingJob, "before_insert")
def _initialize_training_tracking(_mapper, _connection, target: TrainingJob) -> None:
    """Capture immutable deployment/experiment labels for every job creator."""
    if not target.release_id:
        target.release_id = (os.getenv("WAVE_RELEASE_ID", "").strip() or "unlabeled")[
            :128
        ]
    if target.experiment_id:
        return
    try:
        config = json.loads(target.config_json or "{}")
    except (TypeError, json.JSONDecodeError):
        config = {}
    task_spec = config.get("task_spec") if isinstance(config, dict) else None
    experiment_id = (
        task_spec.get("experiment_id") if isinstance(task_spec, dict) else None
    )
    if isinstance(experiment_id, str) and experiment_id.strip():
        target.experiment_id = experiment_id.strip()[:128]
    else:
        target.experiment_id = f"job-{target.id or uuid.uuid4().hex}"[:128]
