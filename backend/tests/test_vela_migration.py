from __future__ import annotations

import json
import os
from pathlib import Path
import subprocess
import sys

from sqlalchemy import create_engine, inspect, text


BACKEND_ROOT = Path(__file__).resolve().parents[1]


def _create_pre_vela_schema(database_url: str) -> None:
    engine = create_engine(database_url)
    statements = [
        "CREATE TABLE users (id INTEGER PRIMARY KEY, username VARCHAR(128))",
        (
            "CREATE TABLE workspaces (id INTEGER PRIMARY KEY, slug VARCHAR(128), "
            "display_name VARCHAR(256), owner_id INTEGER)"
        ),
        (
            "CREATE TABLE workspace_members (id INTEGER PRIMARY KEY, "
            "workspace_id INTEGER, user_id INTEGER, role VARCHAR(32))"
        ),
        (
            "CREATE TABLE projects (id INTEGER PRIMARY KEY, workspace_id INTEGER, "
            "slug VARCHAR(128), name VARCHAR(256))"
        ),
        (
            "CREATE TABLE copilot_sessions (id VARCHAR(64) PRIMARY KEY, "
            "owner_id INTEGER NOT NULL, status VARCHAR(32) NOT NULL, goal_text TEXT, "
            "pipeline_config_json TEXT, job_id VARCHAR(64), "
            "graph_thread_id VARCHAR(64) NOT NULL, current_step VARCHAR(64), "
            "created_at DATETIME, updated_at DATETIME)"
        ),
        "CREATE INDEX ix_copilot_sessions_owner_id ON copilot_sessions(owner_id)",
        "CREATE INDEX ix_copilot_sessions_job_id ON copilot_sessions(job_id)",
        (
            "CREATE TABLE copilot_messages (id VARCHAR(64) PRIMARY KEY, "
            "session_id VARCHAR(64), role VARCHAR(32), content_json TEXT, "
            "created_at DATETIME)"
        ),
        (
            "CREATE INDEX ix_copilot_messages_session_id "
            "ON copilot_messages(session_id)"
        ),
        (
            "CREATE TABLE copilot_pending_actions (id VARCHAR(64) PRIMARY KEY, "
            "session_id VARCHAR(64), tool_name VARCHAR(128), arguments_json TEXT, "
            "risk VARCHAR(16), summary TEXT, decision VARCHAR(16), comment TEXT, "
            "created_at DATETIME)"
        ),
        (
            "CREATE INDEX ix_copilot_pending_actions_session_id "
            "ON copilot_pending_actions(session_id)"
        ),
        (
            "CREATE TABLE agent_sessions (id VARCHAR(64) PRIMARY KEY, "
            "user_id INTEGER, compute_target_kind VARCHAR(16), "
            "compute_target_id VARCHAR(128), title VARCHAR(256), messages_json TEXT, "
            "created_at DATETIME, updated_at DATETIME)"
        ),
        (
            "CREATE TABLE agent_action_proposals (id VARCHAR(64) PRIMARY KEY, "
            "user_id INTEGER, session_id VARCHAR(64), tool_name VARCHAR(128), "
            "risk_tier INTEGER, target_kind VARCHAR(16), target_id VARCHAR(128), "
            "command_id VARCHAR(64), summary TEXT, payload_json TEXT, "
            "status VARCHAR(32), created_at DATETIME, resolved_at DATETIME, "
            "resolved_by INTEGER, execution_result_json TEXT)"
        ),
    ]
    with engine.begin() as connection:
        for statement in statements:
            connection.exec_driver_sql(statement)
        connection.execute(text("INSERT INTO users(id, username) VALUES (1, 'legacy')"))
        connection.execute(
            text(
                "INSERT INTO workspaces(id, slug, display_name, owner_id) "
                "VALUES (1, 'legacy', 'Legacy', 1)"
            )
        )
        connection.execute(
            text(
                "INSERT INTO workspace_members(id, workspace_id, user_id, role) "
                "VALUES (1, 1, 1, 'owner')"
            )
        )
        connection.execute(
            text(
                "INSERT INTO agent_sessions("
                "id, user_id, title, messages_json"
                ") VALUES (:id, 1, 'Old Agent session', :messages)"
            ),
            {
                "id": "old-session",
                "messages": json.dumps([{"role": "user", "content": "hello"}]),
            },
        )
        connection.execute(
            text(
                "INSERT INTO agent_action_proposals("
                "id, user_id, session_id, tool_name, risk_tier, summary, "
                "payload_json, status"
                ") VALUES ("
                "'old-proposal', 1, 'old-session', 'training_create', 2, "
                "'Old proposal', '{}', 'pending'"
                ")"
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


def test_vela_migration_moves_legacy_agent_data_and_downgrades(
    tmp_path: Path,
) -> None:
    database_url = f"sqlite:///{(tmp_path / 'migration.db').as_posix()}"
    _create_pre_vela_schema(database_url)
    _alembic(database_url, "stamp", "f1a2b3c4d5e6")
    _alembic(database_url, "upgrade", "head")

    engine = create_engine(database_url)
    with engine.connect() as connection:
        assert (
            connection.execute(
                text("SELECT version_num FROM alembic_version")
            ).scalar_one()
            == "b7c9d1e3f5a7"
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
        }.issubset(table_names)

    _alembic(database_url, "downgrade", "f1a2b3c4d5e6")
    with engine.connect() as connection:
        table_names = set(inspect(connection).get_table_names())
        assert "agent_tokens" not in table_names
        assert "agent_turn_traces" not in table_names
        assert "agent_audit_events" not in table_names
        columns = {
            item["name"] for item in inspect(connection).get_columns("copilot_sessions")
        }
        assert "selected_skill" not in columns
        assert (
            connection.execute(
                text("SELECT COUNT(*) FROM copilot_sessions")
            ).scalar_one()
            == 0
        )
