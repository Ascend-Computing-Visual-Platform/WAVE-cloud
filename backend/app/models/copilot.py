from __future__ import annotations

from datetime import datetime
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from app.models.user import User

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.models._base import _uuid


class CopilotSession(Base):
    __tablename__ = "copilot_sessions"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=_uuid)
    owner_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    workspace_id: Mapped[int | None] = mapped_column(
        ForeignKey("workspaces.id"), nullable=True, index=True
    )
    project_id: Mapped[int | None] = mapped_column(
        ForeignKey("projects.id"), nullable=True, index=True
    )
    status: Mapped[str] = mapped_column(
        String(32), default="active"
    )  # active|waiting_approval|completed|failed
    goal_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    pipeline_config_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    job_id: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    graph_thread_id: Mapped[str] = mapped_column(String(64), default=_uuid)
    current_step: Mapped[str | None] = mapped_column(String(64), nullable=True)
    llm_provider: Mapped[str | None] = mapped_column(String(64), nullable=True)
    llm_model: Mapped[str | None] = mapped_column(String(128), nullable=True)
    selected_skill: Mapped[str | None] = mapped_column(String(128), nullable=True)
    degraded_mode: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default="0"
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    owner: Mapped["User"] = relationship(back_populates="copilot_sessions")
    messages: Mapped[list["CopilotMessage"]] = relationship(
        back_populates="session", cascade="all, delete-orphan"
    )
    pending_actions: Mapped[list["CopilotPendingAction"]] = relationship(
        back_populates="session", cascade="all, delete-orphan"
    )


class CopilotMessage(Base):
    __tablename__ = "copilot_messages"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=_uuid)
    session_id: Mapped[str] = mapped_column(
        ForeignKey("copilot_sessions.id"), index=True
    )
    role: Mapped[str] = mapped_column(String(32))  # user|assistant|system|tool
    content_json: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )

    session: Mapped[CopilotSession] = relationship(back_populates="messages")


class CopilotPendingAction(Base):
    __tablename__ = "copilot_pending_actions"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=_uuid)
    session_id: Mapped[str] = mapped_column(
        ForeignKey("copilot_sessions.id"), index=True
    )
    owner_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id"), nullable=True, index=True
    )
    workspace_id: Mapped[int | None] = mapped_column(
        ForeignKey("workspaces.id"), nullable=True, index=True
    )
    project_id: Mapped[int | None] = mapped_column(
        ForeignKey("projects.id"), nullable=True, index=True
    )
    tool_name: Mapped[str] = mapped_column(String(128))
    arguments_json: Mapped[str] = mapped_column(Text)
    risk: Mapped[str] = mapped_column(String(16))  # low|medium|high
    risk_tier: Mapped[int] = mapped_column(Integer, default=2, server_default="2")
    summary: Mapped[str] = mapped_column(Text)
    decision: Mapped[str] = mapped_column(
        String(16), default="pending"
    )  # pending|approved|executing|executed|rejected|failed
    comment: Mapped[str | None] = mapped_column(Text, nullable=True)
    request_source: Mapped[str] = mapped_column(
        String(32), default="builtin", server_default="builtin"
    )
    idempotency_key: Mapped[str | None] = mapped_column(
        String(128), nullable=True, unique=True, index=True
    )
    execution_result_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    resolved_by: Mapped[int | None] = mapped_column(
        ForeignKey("users.id"), nullable=True
    )
    resolved_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    executed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )

    session: Mapped[CopilotSession] = relationship(back_populates="pending_actions")
