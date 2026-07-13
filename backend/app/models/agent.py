"""WAVE Agent 数据模型 — AgentSession, AgentActionProposal, ExecutorRegistration."""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.models._base import _uuid


class AgentSession(Base):
    """Agent 对话会话。"""

    __tablename__ = "agent_sessions"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=_uuid)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    compute_target_kind: Mapped[str | None] = mapped_column(
        String(16), nullable=True
    )  # local | cloud
    compute_target_id: Mapped[str | None] = mapped_column(
        String(128), nullable=True
    )  # device_session_id / binding_id
    title: Mapped[str | None] = mapped_column(String(256), nullable=True)
    messages_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    proposals: Mapped[list["AgentActionProposal"]] = relationship(
        back_populates="session", cascade="all, delete-orphan"
    )


class AgentActionProposal(Base):
    """Tier 2 敏感操作审批提案。"""

    __tablename__ = "agent_action_proposals"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=_uuid)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    session_id: Mapped[str] = mapped_column(ForeignKey("agent_sessions.id"), index=True)
    tool_name: Mapped[str] = mapped_column(String(128))
    risk_tier: Mapped[int] = mapped_column(Integer, default=2)
    target_kind: Mapped[str | None] = mapped_column(String(16), nullable=True)
    target_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    command_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    summary: Mapped[str] = mapped_column(Text, default="")
    payload_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(
        String(32), default="pending"
    )  # pending|approved|rejected|expired|executed|failed
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    resolved_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    resolved_by: Mapped[int | None] = mapped_column(Integer, nullable=True)  # user_id
    execution_result_json: Mapped[str | None] = mapped_column(Text, nullable=True)

    session: Mapped["AgentSession"] = relationship(back_populates="proposals")


class ExecutorRegistration(Base):
    """已注册的本地算力客户端（Executor）。"""

    __tablename__ = "executor_registrations"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=_uuid)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    device_name: Mapped[str] = mapped_column(String(256))
    device_id: Mapped[str] = mapped_column(String(128), unique=True, index=True)
    executor_token: Mapped[str] = mapped_column(String(512))
    capabilities_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(
        String(32), default="offline"
    )  # online|offline|busy
    last_heartbeat_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
