"""add unified WAVE Agent sessions, PATs, traces, and legacy data migration

Revision ID: b7c9d1e3f5a7
Revises: f1a2b3c4d5e6
Create Date: 2026-07-29
"""

from __future__ import annotations

import hashlib
import json
from collections.abc import Sequence
from typing import Any

from alembic import op
import sqlalchemy as sa


revision: str = "b7c9d1e3f5a7"
down_revision: str | None = "f1a2b3c4d5e6"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _legacy_id(kind: str, value: Any) -> str:
    digest = hashlib.sha256(f"{kind}:{value}".encode()).hexdigest()
    return f"legacy-{digest[:56]}"


def _json_object(value: Any) -> str:
    if isinstance(value, dict):
        payload = value
    elif isinstance(value, str):
        payload = {"text": value}
    else:
        payload = {"value": value}
    return json.dumps(payload, ensure_ascii=False)


def _single_workspace_by_user(connection: sa.Connection) -> dict[int, int]:
    workspaces = sa.Table("workspaces", sa.MetaData(), autoload_with=connection)
    members = sa.Table("workspace_members", sa.MetaData(), autoload_with=connection)
    candidates: dict[int, set[int]] = {}
    for owner_id, workspace_id in connection.execute(
        sa.select(workspaces.c.owner_id, workspaces.c.id)
    ):
        candidates.setdefault(int(owner_id), set()).add(int(workspace_id))
    for user_id, workspace_id in connection.execute(
        sa.select(members.c.user_id, members.c.workspace_id)
    ):
        candidates.setdefault(int(user_id), set()).add(int(workspace_id))
    return {
        user_id: next(iter(workspace_ids))
        for user_id, workspace_ids in candidates.items()
        if len(workspace_ids) == 1
    }


def _migrate_legacy_agent_data() -> None:
    connection = op.get_bind()
    inspector = sa.inspect(connection)
    tables = set(inspector.get_table_names())
    if not {"agent_sessions", "agent_action_proposals"}.issubset(tables):
        return

    metadata = sa.MetaData()
    legacy_sessions = sa.Table("agent_sessions", metadata, autoload_with=connection)
    legacy_proposals = sa.Table(
        "agent_action_proposals", metadata, autoload_with=connection
    )
    sessions = sa.Table("copilot_sessions", metadata, autoload_with=connection)
    messages = sa.Table("copilot_messages", metadata, autoload_with=connection)
    proposals = sa.Table("copilot_pending_actions", metadata, autoload_with=connection)
    workspace_by_user = _single_workspace_by_user(connection)

    session_map: dict[str, str] = {}
    existing_session_ids = set(
        connection.execute(sa.select(sessions.c.id)).scalars().all()
    )
    for row in connection.execute(sa.select(legacy_sessions)).mappings():
        old_id = str(row["id"])
        new_id = _legacy_id("agent-session", old_id)
        session_map[old_id] = new_id
        if new_id not in existing_session_ids:
            connection.execute(
                sessions.insert().values(
                    id=new_id,
                    owner_id=row["user_id"],
                    workspace_id=workspace_by_user.get(int(row["user_id"])),
                    project_id=None,
                    status="active",
                    goal_text=row.get("title") or "Migrated WAVE Agent session",
                    pipeline_config_json=None,
                    job_id=None,
                    graph_thread_id=_legacy_id("agent-thread", old_id),
                    current_step="legacy_agent_migration",
                    llm_provider=None,
                    llm_model=None,
                    selected_skill=None,
                    degraded_mode=True,
                    created_at=row.get("created_at"),
                    updated_at=row.get("updated_at"),
                )
            )
            existing_session_ids.add(new_id)

        raw_messages = row.get("messages_json")
        try:
            parsed_messages = json.loads(raw_messages) if raw_messages else []
        except (json.JSONDecodeError, TypeError):
            parsed_messages = [
                {
                    "role": "system",
                    "content": {
                        "text": "旧 Agent 消息无法解析，原始内容未迁移。",
                        "migration_error": "invalid_messages_json",
                    },
                }
            ]
        if not isinstance(parsed_messages, list):
            parsed_messages = []
        for index, item in enumerate(parsed_messages):
            if not isinstance(item, dict):
                item = {"role": "assistant", "content": item}
            message_id = _legacy_id("agent-message", f"{old_id}:{index}")
            already_exists = connection.execute(
                sa.select(messages.c.id).where(messages.c.id == message_id)
            ).scalar_one_or_none()
            if already_exists:
                continue
            role = str(item.get("role") or "assistant")
            if role not in {"user", "assistant", "system", "tool"}:
                role = "assistant"
            content = item.get("content", item.get("text", item))
            connection.execute(
                messages.insert().values(
                    id=message_id,
                    session_id=new_id,
                    role=role,
                    content_json=_json_object(content),
                    created_at=row.get("created_at"),
                )
            )

    existing_proposal_ids = set(
        connection.execute(sa.select(proposals.c.id)).scalars().all()
    )
    for row in connection.execute(sa.select(legacy_proposals)).mappings():
        old_session_id = str(row["session_id"])
        new_session_id = session_map.get(old_session_id)
        if not new_session_id:
            continue
        proposal_id = _legacy_id("agent-proposal", row["id"])
        if proposal_id in existing_proposal_ids:
            continue
        risk_tier = int(row.get("risk_tier") or 2)
        status = str(row.get("status") or "pending")
        if status not in {
            "pending",
            "approved",
            "rejected",
            "executed",
            "failed",
        }:
            status = "rejected" if status == "expired" else "failed"
        connection.execute(
            proposals.insert().values(
                id=proposal_id,
                session_id=new_session_id,
                owner_id=row["user_id"],
                workspace_id=workspace_by_user.get(int(row["user_id"])),
                project_id=None,
                tool_name=row["tool_name"],
                arguments_json=row.get("payload_json") or "{}",
                risk="high" if risk_tier >= 2 else "medium",
                risk_tier=risk_tier,
                summary=row.get("summary") or "Migrated Agent proposal",
                decision=status,
                comment=None,
                request_source="legacy_agent",
                idempotency_key=f"legacy:{proposal_id}",
                execution_result_json=row.get("execution_result_json"),
                error_message=None,
                resolved_by=row.get("resolved_by"),
                resolved_at=row.get("resolved_at"),
                executed_at=(row.get("resolved_at") if status == "executed" else None),
                created_at=row.get("created_at"),
            )
        )
        existing_proposal_ids.add(proposal_id)


def upgrade() -> None:
    with op.batch_alter_table("copilot_sessions") as batch_op:
        batch_op.add_column(sa.Column("workspace_id", sa.Integer(), nullable=True))
        batch_op.add_column(sa.Column("project_id", sa.Integer(), nullable=True))
        batch_op.add_column(
            sa.Column("llm_provider", sa.String(length=64), nullable=True)
        )
        batch_op.add_column(
            sa.Column("llm_model", sa.String(length=128), nullable=True)
        )
        batch_op.add_column(
            sa.Column("selected_skill", sa.String(length=128), nullable=True)
        )
        batch_op.add_column(
            sa.Column(
                "degraded_mode",
                sa.Boolean(),
                nullable=False,
                server_default=sa.text("0"),
            )
        )
        batch_op.create_foreign_key(
            "fk_copilot_sessions_workspace_id",
            "workspaces",
            ["workspace_id"],
            ["id"],
        )
        batch_op.create_foreign_key(
            "fk_copilot_sessions_project_id",
            "projects",
            ["project_id"],
            ["id"],
        )
        batch_op.create_index(
            "ix_copilot_sessions_workspace_id", ["workspace_id"], unique=False
        )
        batch_op.create_index(
            "ix_copilot_sessions_project_id", ["project_id"], unique=False
        )

    with op.batch_alter_table("copilot_pending_actions") as batch_op:
        batch_op.add_column(sa.Column("owner_id", sa.Integer(), nullable=True))
        batch_op.add_column(sa.Column("workspace_id", sa.Integer(), nullable=True))
        batch_op.add_column(sa.Column("project_id", sa.Integer(), nullable=True))
        batch_op.add_column(
            sa.Column(
                "risk_tier",
                sa.Integer(),
                nullable=False,
                server_default=sa.text("2"),
            )
        )
        batch_op.add_column(
            sa.Column(
                "request_source",
                sa.String(length=32),
                nullable=False,
                server_default="builtin",
            )
        )
        batch_op.add_column(
            sa.Column("idempotency_key", sa.String(length=128), nullable=True)
        )
        batch_op.add_column(
            sa.Column("execution_result_json", sa.Text(), nullable=True)
        )
        batch_op.add_column(sa.Column("error_message", sa.Text(), nullable=True))
        batch_op.add_column(sa.Column("resolved_by", sa.Integer(), nullable=True))
        batch_op.add_column(
            sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True)
        )
        batch_op.add_column(
            sa.Column("executed_at", sa.DateTime(timezone=True), nullable=True)
        )
        batch_op.create_foreign_key(
            "fk_copilot_pending_actions_owner_id",
            "users",
            ["owner_id"],
            ["id"],
        )
        batch_op.create_foreign_key(
            "fk_copilot_pending_actions_workspace_id",
            "workspaces",
            ["workspace_id"],
            ["id"],
        )
        batch_op.create_foreign_key(
            "fk_copilot_pending_actions_project_id",
            "projects",
            ["project_id"],
            ["id"],
        )
        batch_op.create_foreign_key(
            "fk_copilot_pending_actions_resolved_by",
            "users",
            ["resolved_by"],
            ["id"],
        )
        batch_op.create_index(
            "ix_copilot_pending_actions_owner_id", ["owner_id"], unique=False
        )
        batch_op.create_index(
            "ix_copilot_pending_actions_workspace_id",
            ["workspace_id"],
            unique=False,
        )
        batch_op.create_index(
            "ix_copilot_pending_actions_project_id", ["project_id"], unique=False
        )
        batch_op.create_index(
            "ix_copilot_pending_actions_idempotency_key",
            ["idempotency_key"],
            unique=True,
        )

    op.create_table(
        "agent_tokens",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("owner_id", sa.Integer(), nullable=False),
        sa.Column("workspace_id", sa.Integer(), nullable=False),
        sa.Column("label", sa.String(length=128), nullable=False),
        sa.Column("token_prefix", sa.String(length=24), nullable=False),
        sa.Column("token_hash", sa.String(length=64), nullable=False),
        sa.Column("scopes_json", sa.Text(), nullable=False),
        sa.Column("rotated_from_id", sa.String(length=64), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_used_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["owner_id"], ["users.id"]),
        sa.ForeignKeyConstraint(["workspace_id"], ["workspaces.id"]),
        sa.ForeignKeyConstraint(["rotated_from_id"], ["agent_tokens.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_agent_tokens_owner_id", "agent_tokens", ["owner_id"])
    op.create_index("ix_agent_tokens_workspace_id", "agent_tokens", ["workspace_id"])
    op.create_index("ix_agent_tokens_token_prefix", "agent_tokens", ["token_prefix"])
    op.create_index(
        "ix_agent_tokens_token_hash", "agent_tokens", ["token_hash"], unique=True
    )
    op.create_index("ix_agent_tokens_expires_at", "agent_tokens", ["expires_at"])
    op.create_index("ix_agent_tokens_revoked_at", "agent_tokens", ["revoked_at"])

    op.create_table(
        "agent_turn_traces",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("session_id", sa.String(length=64), nullable=True),
        sa.Column("owner_id", sa.Integer(), nullable=False),
        sa.Column("workspace_id", sa.Integer(), nullable=False),
        sa.Column("project_id", sa.Integer(), nullable=True),
        sa.Column("source", sa.String(length=32), nullable=False),
        sa.Column("skill_name", sa.String(length=128), nullable=True),
        sa.Column("tools_json", sa.Text(), server_default="[]", nullable=False),
        sa.Column("input_summary_json", sa.Text(), nullable=True),
        sa.Column("result_summary_json", sa.Text(), nullable=True),
        sa.Column("proposal_id", sa.String(length=64), nullable=True),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column("error_code", sa.String(length=64), nullable=True),
        sa.Column("error_message", sa.Text(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["session_id"], ["copilot_sessions.id"]),
        sa.ForeignKeyConstraint(["owner_id"], ["users.id"]),
        sa.ForeignKeyConstraint(["workspace_id"], ["workspaces.id"]),
        sa.ForeignKeyConstraint(["project_id"], ["projects.id"]),
        sa.ForeignKeyConstraint(["proposal_id"], ["copilot_pending_actions.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_agent_turn_traces_session_id", "agent_turn_traces", ["session_id"]
    )
    op.create_index("ix_agent_turn_traces_owner_id", "agent_turn_traces", ["owner_id"])
    op.create_index(
        "ix_agent_turn_traces_workspace_id",
        "agent_turn_traces",
        ["workspace_id"],
    )
    op.create_index(
        "ix_agent_turn_traces_project_id", "agent_turn_traces", ["project_id"]
    )
    op.create_index(
        "ix_agent_turn_traces_proposal_id",
        "agent_turn_traces",
        ["proposal_id"],
    )

    op.create_table(
        "agent_audit_events",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("owner_id", sa.Integer(), nullable=False),
        sa.Column("workspace_id", sa.Integer(), nullable=False),
        sa.Column("actor_kind", sa.String(length=32), nullable=False),
        sa.Column("action", sa.String(length=128), nullable=False),
        sa.Column("resource_kind", sa.String(length=64), nullable=True),
        sa.Column("resource_id", sa.String(length=128), nullable=True),
        sa.Column("risk_tier", sa.Integer(), nullable=False),
        sa.Column("success", sa.Integer(), nullable=False),
        sa.Column("detail_json", sa.Text(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["owner_id"], ["users.id"]),
        sa.ForeignKeyConstraint(["workspace_id"], ["workspaces.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_agent_audit_events_owner_id", "agent_audit_events", ["owner_id"]
    )
    op.create_index(
        "ix_agent_audit_events_workspace_id",
        "agent_audit_events",
        ["workspace_id"],
    )
    op.create_index("ix_agent_audit_events_action", "agent_audit_events", ["action"])

    _migrate_legacy_agent_data()


def downgrade() -> None:
    connection = op.get_bind()
    inspector = sa.inspect(connection)
    if {
        "copilot_sessions",
        "copilot_messages",
        "copilot_pending_actions",
    }.issubset(inspector.get_table_names()):
        metadata = sa.MetaData()
        sessions = sa.Table("copilot_sessions", metadata, autoload_with=connection)
        messages = sa.Table("copilot_messages", metadata, autoload_with=connection)
        proposals = sa.Table(
            "copilot_pending_actions", metadata, autoload_with=connection
        )
        legacy_session_ids = list(
            connection.execute(
                sa.select(sessions.c.id).where(
                    sessions.c.current_step == "legacy_agent_migration"
                )
            ).scalars()
        )
        if legacy_session_ids:
            connection.execute(
                proposals.delete().where(proposals.c.session_id.in_(legacy_session_ids))
            )
            connection.execute(
                messages.delete().where(messages.c.session_id.in_(legacy_session_ids))
            )
            connection.execute(
                sessions.delete().where(sessions.c.id.in_(legacy_session_ids))
            )

    op.drop_index("ix_agent_audit_events_action", table_name="agent_audit_events")
    op.drop_index("ix_agent_audit_events_workspace_id", table_name="agent_audit_events")
    op.drop_index("ix_agent_audit_events_owner_id", table_name="agent_audit_events")
    op.drop_table("agent_audit_events")

    op.drop_index("ix_agent_turn_traces_proposal_id", table_name="agent_turn_traces")
    op.drop_index("ix_agent_turn_traces_project_id", table_name="agent_turn_traces")
    op.drop_index("ix_agent_turn_traces_workspace_id", table_name="agent_turn_traces")
    op.drop_index("ix_agent_turn_traces_owner_id", table_name="agent_turn_traces")
    op.drop_index("ix_agent_turn_traces_session_id", table_name="agent_turn_traces")
    op.drop_table("agent_turn_traces")

    op.drop_index("ix_agent_tokens_revoked_at", table_name="agent_tokens")
    op.drop_index("ix_agent_tokens_expires_at", table_name="agent_tokens")
    op.drop_index("ix_agent_tokens_token_hash", table_name="agent_tokens")
    op.drop_index("ix_agent_tokens_token_prefix", table_name="agent_tokens")
    op.drop_index("ix_agent_tokens_workspace_id", table_name="agent_tokens")
    op.drop_index("ix_agent_tokens_owner_id", table_name="agent_tokens")
    op.drop_table("agent_tokens")

    with op.batch_alter_table("copilot_pending_actions") as batch_op:
        batch_op.drop_index("ix_copilot_pending_actions_idempotency_key")
        batch_op.drop_index("ix_copilot_pending_actions_project_id")
        batch_op.drop_index("ix_copilot_pending_actions_workspace_id")
        batch_op.drop_index("ix_copilot_pending_actions_owner_id")
        batch_op.drop_constraint(
            "fk_copilot_pending_actions_resolved_by", type_="foreignkey"
        )
        batch_op.drop_constraint(
            "fk_copilot_pending_actions_project_id", type_="foreignkey"
        )
        batch_op.drop_constraint(
            "fk_copilot_pending_actions_workspace_id", type_="foreignkey"
        )
        batch_op.drop_constraint(
            "fk_copilot_pending_actions_owner_id", type_="foreignkey"
        )
        batch_op.drop_column("executed_at")
        batch_op.drop_column("resolved_at")
        batch_op.drop_column("resolved_by")
        batch_op.drop_column("error_message")
        batch_op.drop_column("execution_result_json")
        batch_op.drop_column("idempotency_key")
        batch_op.drop_column("request_source")
        batch_op.drop_column("risk_tier")
        batch_op.drop_column("project_id")
        batch_op.drop_column("workspace_id")
        batch_op.drop_column("owner_id")

    with op.batch_alter_table("copilot_sessions") as batch_op:
        batch_op.drop_index("ix_copilot_sessions_project_id")
        batch_op.drop_index("ix_copilot_sessions_workspace_id")
        batch_op.drop_constraint("fk_copilot_sessions_project_id", type_="foreignkey")
        batch_op.drop_constraint("fk_copilot_sessions_workspace_id", type_="foreignkey")
        batch_op.drop_column("degraded_mode")
        batch_op.drop_column("selected_skill")
        batch_op.drop_column("llm_model")
        batch_op.drop_column("llm_provider")
        batch_op.drop_column("project_id")
        batch_op.drop_column("workspace_id")
