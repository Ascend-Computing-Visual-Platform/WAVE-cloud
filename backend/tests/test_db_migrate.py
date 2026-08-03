from __future__ import annotations

import importlib.util
from pathlib import Path

from sqlalchemy import text

from app.database import engine
from app.db_models import CopilotPendingAction
from app.db_migrate import (
    ensure_project_trash_schema,
    ensure_saved_workflows_schema,
    ensure_workspace_schema,
    _table_columns,
    _workspace_columns,
)


def test_rebuilds_legacy_workspace_table() -> None:
    """Legacy schema (name/plan) should be detected and rebuilt to new schema (display_name)."""
    with engine.begin() as conn:
        conn.execute(text("DROP TABLE IF EXISTS projects"))
        conn.execute(text("DROP TABLE IF EXISTS workspace_members"))
        conn.execute(text("DROP TABLE IF EXISTS workspaces"))
        conn.execute(
            text(
                """
                CREATE TABLE workspaces (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    name VARCHAR(256),
                    slug VARCHAR(128) UNIQUE,
                    plan VARCHAR(64),
                    owner_id INTEGER
                )
                """
            )
        )

    cols = _workspace_columns(engine)
    assert "name" in cols
    assert "plan" in cols
    assert "display_name" not in cols

    ensure_workspace_schema(engine)

    cols = _workspace_columns(engine)
    assert "display_name" in cols
    assert "name" not in cols
    assert "plan" not in cols


def test_ensure_project_trash_schema_adds_missing_columns() -> None:
    with engine.begin() as conn:
        conn.execute(text("DROP TABLE IF EXISTS projects"))
        conn.execute(
            text(
                """
                CREATE TABLE projects (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    workspace_id INTEGER NOT NULL,
                    slug VARCHAR(128) NOT NULL,
                    name VARCHAR(256) NOT NULL
                )
                """
            )
        )
        conn.execute(text("DROP TABLE IF EXISTS project_folders"))
        conn.execute(
            text(
                """
                CREATE TABLE project_folders (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    workspace_id INTEGER NOT NULL,
                    name VARCHAR(256) NOT NULL
                )
                """
            )
        )

    assert "original_folder_path" not in _table_columns(engine, "projects")
    assert "deleted_at" not in _table_columns(engine, "project_folders")

    ensure_project_trash_schema(engine)

    assert "original_folder_path" in _table_columns(engine, "projects")
    assert "deleted_at" in _table_columns(engine, "project_folders")
    assert "deleted_by" in _table_columns(engine, "project_folders")


def test_ensure_saved_workflows_schema_adds_folder_id() -> None:
    with engine.begin() as conn:
        conn.execute(text("DROP TABLE IF EXISTS saved_workflows"))
        conn.execute(
            text(
                """
                CREATE TABLE saved_workflows (
                    id VARCHAR(64) PRIMARY KEY,
                    owner_id INTEGER NOT NULL,
                    project_id INTEGER,
                    url_slug VARCHAR(256),
                    name VARCHAR(256),
                    definition_json TEXT NOT NULL,
                    updated_at DATETIME,
                    created_at DATETIME,
                    deleted_at DATETIME
                )
                """
            )
        )

    assert "folder_id" not in _table_columns(engine, "saved_workflows")

    ensure_saved_workflows_schema(engine)

    assert "folder_id" in _table_columns(engine, "saved_workflows")


def test_copilot_pending_action_has_approval_audit_columns() -> None:
    assert "approved_by_user_id" in CopilotPendingAction.__table__.columns
    assert "decided_at" in CopilotPendingAction.__table__.columns


def test_copilot_approval_audit_revision_executes_symmetric_upgrade_and_downgrade(
    monkeypatch,
) -> None:
    migration_path = (
        Path(__file__).resolve().parents[1]
        / "alembic/versions/f6a1b2c3d4e5_add_copilot_approval_audit.py"
    )
    spec = importlib.util.spec_from_file_location("copilot_approval_audit", migration_path)
    assert spec and spec.loader
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    calls: list[tuple[object, ...]] = []

    monkeypatch.setattr(
        module.op,
        "add_column",
        lambda table, column: calls.append(("add_column", table, column.name)),
    )
    monkeypatch.setattr(
        module.op,
        "create_foreign_key",
        lambda *args: calls.append(("create_foreign_key", *args)),
    )
    monkeypatch.setattr(
        module.op,
        "drop_constraint",
        lambda *args, **kwargs: calls.append(("drop_constraint", *args, kwargs["type_"])),
    )
    monkeypatch.setattr(
        module.op,
        "drop_column",
        lambda table, column: calls.append(("drop_column", table, column)),
    )

    module.upgrade()
    module.downgrade()

    assert calls == [
        ("add_column", "copilot_pending_actions", "approved_by_user_id"),
        ("add_column", "copilot_pending_actions", "decided_at"),
        (
            "create_foreign_key",
            "fk_copilot_pending_actions_approved_by_user_id_users",
            "copilot_pending_actions",
            "users",
            ["approved_by_user_id"],
            ["id"],
        ),
        (
            "drop_constraint",
            "fk_copilot_pending_actions_approved_by_user_id_users",
            "copilot_pending_actions",
            "foreignkey",
        ),
        ("drop_column", "copilot_pending_actions", "decided_at"),
        ("drop_column", "copilot_pending_actions", "approved_by_user_id"),
    ]
