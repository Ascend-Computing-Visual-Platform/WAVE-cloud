from __future__ import annotations

import json
import os
from pathlib import Path
import subprocess
import sys

import pytest
from sqlalchemy import (
    Column,
    DateTime,
    Index,
    Integer,
    MetaData,
    String,
    Table,
    Text,
    create_engine,
    inspect,
    text,
)


BACKEND_ROOT = Path(__file__).resolve().parents[1]


def _create_pre_vela_schema(database_url: str) -> None:
    engine = create_engine(database_url)
    metadata = MetaData()
    users = Table(
        "users",
        metadata,
        Column("id", Integer, primary_key=True),
        Column("username", String(128)),
    )
    workspaces = Table(
        "workspaces",
        metadata,
        Column("id", Integer, primary_key=True),
        Column("slug", String(128)),
        Column("display_name", String(256)),
        Column("owner_id", Integer),
    )
    members = Table(
        "workspace_members",
        metadata,
        Column("id", Integer, primary_key=True),
        Column("workspace_id", Integer),
        Column("user_id", Integer),
        Column("role", String(32)),
    )
    Table(
        "projects",
        metadata,
        Column("id", Integer, primary_key=True),
        Column("workspace_id", Integer),
        Column("slug", String(128)),
        Column("name", String(256)),
    )
    training_jobs = Table(
        "training_jobs",
        metadata,
        Column("id", String(64), primary_key=True),
        Column("owner_id", Integer, nullable=False),
        Column("wave_project_id", Integer),
        Column("name", String(256), nullable=False),
        Column("status", String(32), nullable=False),
        Column("mode", String(16), nullable=False),
        Column("git_commit", String(64)),
        Column("obs_checkpoint_key", String(1024)),
        Column("db_meta_version", String(64)),
        Column("created_at", DateTime),
        Column("updated_at", DateTime),
    )
    Index("ix_training_jobs_owner_id", training_jobs.c.owner_id)
    Index("ix_training_jobs_wave_project_id", training_jobs.c.wave_project_id)
    Table(
        "saved_workflows",
        metadata,
        Column("id", String(64), primary_key=True),
        Column("owner_id", Integer),
        Column("project_id", Integer),
        Column("folder_id", Integer),
        Column("url_slug", String(256)),
        Column("name", String(256)),
        Column("definition_json", Text),
        Column("updated_at", DateTime),
        Column("created_at", DateTime),
        Column("deleted_at", DateTime),
    )
    Table(
        "model_files",
        metadata,
        Column("id", String(64), primary_key=True),
        Column("owner_id", Integer, nullable=False),
        Column("filename", String(512), nullable=False),
        Column("storage_key", String(1024), nullable=False),
        Column("size_bytes", Integer, nullable=False),
        Column("created_at", DateTime),
    )
    sessions = Table(
        "copilot_sessions",
        metadata,
        Column("id", String(64), primary_key=True),
        Column("owner_id", Integer, nullable=False),
        Column("status", String(32), nullable=False),
        Column("goal_text", Text),
        Column("pipeline_config_json", Text),
        Column("job_id", String(64)),
        Column("graph_thread_id", String(64), nullable=False),
        Column("current_step", String(64)),
        Column("created_at", DateTime),
        Column("updated_at", DateTime),
    )
    Index("ix_copilot_sessions_owner_id", sessions.c.owner_id)
    Index("ix_copilot_sessions_job_id", sessions.c.job_id)
    messages = Table(
        "copilot_messages",
        metadata,
        Column("id", String(64), primary_key=True),
        Column("session_id", String(64)),
        Column("role", String(32)),
        Column("content_json", Text),
        Column("created_at", DateTime),
    )
    Index("ix_copilot_messages_session_id", messages.c.session_id)
    proposals = Table(
        "copilot_pending_actions",
        metadata,
        Column("id", String(64), primary_key=True),
        Column("session_id", String(64)),
        Column("tool_name", String(128)),
        Column("arguments_json", Text),
        Column("risk", String(16)),
        Column("summary", Text),
        Column("decision", String(16)),
        Column("comment", Text),
        Column("created_at", DateTime),
    )
    Index("ix_copilot_pending_actions_session_id", proposals.c.session_id)
    legacy_sessions = Table(
        "agent_sessions",
        metadata,
        Column("id", String(64), primary_key=True),
        Column("user_id", Integer),
        Column("compute_target_kind", String(16)),
        Column("compute_target_id", String(128)),
        Column("title", String(256)),
        Column("messages_json", Text),
        Column("created_at", DateTime),
        Column("updated_at", DateTime),
    )
    legacy_proposals = Table(
        "agent_action_proposals",
        metadata,
        Column("id", String(64), primary_key=True),
        Column("user_id", Integer),
        Column("session_id", String(64)),
        Column("tool_name", String(128)),
        Column("risk_tier", Integer),
        Column("target_kind", String(16)),
        Column("target_id", String(128)),
        Column("command_id", String(64)),
        Column("summary", Text),
        Column("payload_json", Text),
        Column("status", String(32)),
        Column("created_at", DateTime),
        Column("resolved_at", DateTime),
        Column("resolved_by", Integer),
        Column("execution_result_json", Text),
    )
    metadata.create_all(engine)
    with engine.begin() as connection:
        connection.execute(users.insert().values(id=1, username="legacy"))
        connection.execute(
            workspaces.insert().values(
                id=1,
                slug="legacy",
                display_name="Legacy",
                owner_id=1,
            )
        )
        connection.execute(
            members.insert().values(
                id=1,
                workspace_id=1,
                user_id=1,
                role="owner",
            )
        )
        connection.execute(
            legacy_sessions.insert().values(
                id="old-session",
                user_id=1,
                title="Old Agent session",
                messages_json=json.dumps([{"role": "user", "content": "hello"}]),
            )
        )
        connection.execute(
            legacy_proposals.insert().values(
                id="old-proposal",
                user_id=1,
                session_id="old-session",
                tool_name="training_create",
                risk_tier=2,
                summary="Old proposal",
                payload_json="{}",
                status="pending",
            )
        )


def _alembic(database_url: str, *arguments: str) -> None:
    env = {
        **os.environ,
        "DATABASE_URL": database_url,
        "PYTHONPATH": str(BACKEND_ROOT),
    }
    completed = subprocess.run(
        [
            sys.executable,
            "-m",
            "alembic",
            "-c",
            str(BACKEND_ROOT / "alembic.ini"),
            *arguments,
        ],
        cwd=BACKEND_ROOT,
        env=env,
        capture_output=True,
        text=True,
        timeout=60,
        check=False,
    )
    assert completed.returncode == 0, completed.stdout + completed.stderr


def _exercise_vela_migration(database_url: str) -> None:
    _create_pre_vela_schema(database_url)
    _alembic(database_url, "stamp", "f1a2b3c4d5e6")
    _alembic(database_url, "upgrade", "head")

    engine = create_engine(database_url)
    with engine.connect() as connection:
        assert (
            connection.execute(
                text("SELECT version_num FROM alembic_version")
            ).scalar_one()
            == "d4e5f6a7b8c9"
        )
        migrated = connection.execute(
            text(
                "SELECT goal_text, workspace_id, current_step, degraded_mode "
                "FROM copilot_sessions"
            )
        ).one()
        assert migrated == (
            "Old Agent session",
            1,
            "legacy_agent_migration",
            1,
        )
        message = connection.execute(
            text("SELECT role, content_json FROM copilot_messages")
        ).one()
        assert message[0] == "user"
        assert json.loads(message[1]) == {"text": "hello"}
        proposal = connection.execute(
            text(
                "SELECT tool_name, decision, request_source, risk_tier "
                "FROM copilot_pending_actions"
            )
        ).one()
        assert proposal == ("training_create", "pending", "legacy_agent", 2)
        table_names = set(inspect(connection).get_table_names())
        assert {
            "agent_tokens",
            "agent_turn_traces",
            "agent_audit_events",
            "oauth_login_flows",
            "account_deletion_requests",
            "workspace_data_sources",
        }.issubset(table_names)
        model_columns = {
            item["name"] for item in inspect(connection).get_columns("model_files")
        }
        assert "wave_project_id" in model_columns
        oauth_columns = {
            item["name"]
            for item in inspect(connection).get_columns("oauth_login_flows")
        }
        assert "client_binding_hash" in oauth_columns
        saved_workflow_columns = {
            item["name"] for item in inspect(connection).get_columns("saved_workflows")
        }
        assert "workspace_id" in saved_workflow_columns

    _alembic(database_url, "downgrade", "f1a2b3c4d5e6")
    with engine.connect() as connection:
        table_names = set(inspect(connection).get_table_names())
        assert "agent_tokens" not in table_names
        assert "agent_turn_traces" not in table_names
        assert "agent_audit_events" not in table_names
        assert "account_deletion_requests" not in table_names
        assert "workspace_data_sources" not in table_names
        saved_workflow_columns = {
            item["name"] for item in inspect(connection).get_columns("saved_workflows")
        }
        assert "workspace_id" not in saved_workflow_columns
        columns = {
            item["name"] for item in inspect(connection).get_columns("copilot_sessions")
        }
        assert "selected_skill" not in columns
        model_columns = {
            item["name"] for item in inspect(connection).get_columns("model_files")
        }
        assert "wave_project_id" not in model_columns
        assert (
            connection.execute(
                text("SELECT COUNT(*) FROM copilot_sessions")
            ).scalar_one()
            == 0
        )


def test_vela_migration_moves_legacy_agent_data_and_downgrades(
    tmp_path: Path,
) -> None:
    database_url = f"sqlite:///{(tmp_path / 'migration.db').as_posix()}"
    _exercise_vela_migration(database_url)


@pytest.mark.parametrize(
    "database_env",
    ["WAVE_TEST_POSTGRES_URL", "WAVE_TEST_MYSQL_URL"],
)
def test_vela_migration_on_declared_server_databases(database_env: str) -> None:
    database_url = os.getenv(database_env)
    if not database_url:
        pytest.skip(f"{database_env} is not configured")
    _exercise_vela_migration(database_url)
