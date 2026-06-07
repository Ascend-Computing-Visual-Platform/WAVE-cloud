from __future__ import annotations

from datetime import datetime

from sqlalchemy import (
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base
from app.models._base import _uuid


class ProjectFolder(Base):
    __tablename__ = "project_folders"
    __table_args__ = (
        UniqueConstraint(
            "workspace_id", "slug", name="uq_project_folder_workspace_slug"
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    workspace_id: Mapped[int] = mapped_column(ForeignKey("workspaces.id"), index=True)
    parent_id: Mapped[int | None] = mapped_column(
        ForeignKey("project_folders.id"), nullable=True, index=True
    )
    slug: Mapped[str] = mapped_column(String(32), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(256))
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    position: Mapped[float] = mapped_column(Float, default=0.0)
    created_by: Mapped[int | None] = mapped_column(
        ForeignKey("users.id"), nullable=True
    )
    deleted_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True, index=True
    )
    deleted_by: Mapped[int | None] = mapped_column(
        ForeignKey("users.id"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class Project(Base):
    __tablename__ = "projects"
    __table_args__ = (
        UniqueConstraint("workspace_id", "slug", name="uq_project_workspace_slug"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    workspace_id: Mapped[int] = mapped_column(ForeignKey("workspaces.id"), index=True)
    folder_id: Mapped[int | None] = mapped_column(
        ForeignKey("project_folders.id"), nullable=True, index=True
    )
    slug: Mapped[str] = mapped_column(String(128))
    name: Mapped[str] = mapped_column(String(256))
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    visibility: Mapped[str] = mapped_column(String(32), default="private")
    project_type: Mapped[str] = mapped_column(String(64), default="general")
    default_branch: Mapped[str] = mapped_column(String(128), default="main")
    has_git: Mapped[bool] = mapped_column(default=False)
    workflow_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    label_config_xml: Mapped[str | None] = mapped_column(Text, nullable=True)
    preview_default_image_key: Mapped[str | None] = mapped_column(
        String(512), nullable=True
    )
    created_by: Mapped[int | None] = mapped_column(
        ForeignKey("users.id"), nullable=True
    )
    archived_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    original_folder_path: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class ProjectVersion(Base):
    """项目数据集版本 — 对 Roboflow Generate 的版本快照。"""

    __tablename__ = "project_versions"
    __table_args__ = (
        UniqueConstraint("project_id", "version_num", name="uq_project_version_num"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=_uuid)
    project_id: Mapped[int] = mapped_column(ForeignKey("projects.id"), index=True)
    version_num: Mapped[int] = mapped_column(Integer)  # v1, v2, …
    name: Mapped[str] = mapped_column(String(256))
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(
        String(32), default="ready"
    )  # creating|ready|failed
    image_count: Mapped[int] = mapped_column(Integer, default=0)
    class_count: Mapped[int] = mapped_column(Integer, default=0)
    train_count: Mapped[int] = mapped_column(Integer, default=0)
    valid_count: Mapped[int] = mapped_column(Integer, default=0)
    test_count: Mapped[int] = mapped_column(Integer, default=0)
    resize_strategy: Mapped[str | None] = mapped_column(
        String(64), nullable=True
    )  # e.g. "stretch_512x512"
    preprocessing_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    augmentation_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    image_ids_json: Mapped[str | None] = mapped_column(
        Text, nullable=True
    )  # JSON array of image IDs included
    created_by: Mapped[int | None] = mapped_column(
        ForeignKey("users.id"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class ProjectCollaborator(Base):
    __tablename__ = "project_collaborators"
    __table_args__ = (
        UniqueConstraint("project_id", "user_id", name="uq_project_collaborator"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    project_id: Mapped[int] = mapped_column(ForeignKey("projects.id"), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    permission: Mapped[str] = mapped_column(String(16), default="read")
    added_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    added_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class FolderPermission(Base):
    __tablename__ = "folder_permissions"
    __table_args__ = (
        UniqueConstraint(
            "folder_id",
            "subject_type",
            "subject_id",
            name="uq_folder_permission_subject",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    folder_id: Mapped[int] = mapped_column(ForeignKey("project_folders.id"), index=True)
    subject_type: Mapped[str] = mapped_column(String(16))
    subject_id: Mapped[int] = mapped_column(Integer)
    permission: Mapped[str] = mapped_column(String(16), default="read")
